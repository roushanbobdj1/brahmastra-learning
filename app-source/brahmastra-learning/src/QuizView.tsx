import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleHelp, ListChecks, Sparkles, Star, Trophy, X } from 'lucide-react';
import { loadQuiz, submitQuiz } from './api';
import type { Profile, Quiz, QuizMode, Result } from './types';
import { CurrentAffairsSource, message, SpeakButton } from './ui';
import { SkipOptionalActivity } from './SkipOptionalActivity';
import { studyRpc } from './study';
import { prefetchSpeech, stopSpeech } from './speech';

export function QuizView({ period, mode, changeMode, profile, existing, userId, ready, onFinish }: {
  period: string; mode: QuizMode; changeMode: (mode: QuizMode) => void; profile: Profile;
  existing?: Result; userId: string | null; ready: boolean; onFinish: () => void;
}) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [position, setPosition] = useState(0);
  const [result, setResult] = useState<Result | undefined>(undefined);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [reload, setReload] = useState(0);
  const weekly = mode === 'weekly';
  const [history, setHistory] = useState<{day:string;score:number|null;total:number|null}[]>([]);
  const [review, setReview] = useState<Quiz | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [generateWeekly, setGenerateWeekly] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let current = true;
    studyRpc<typeof history>('study_quiz_history', { weekly }).then(value => { if (current) setHistory(value); })
      .catch(failure => { if (current) setReviewError(message(failure)); });
    return () => { current = false; };
  }, [userId, weekly, result]);
  async function viewReview(day: string) {
    setReviewError('');
    if (!day) { setReview(null); return; }
    try { setReview(await studyRpc<Quiz>('study_quiz_history', { weekly, selected_day: day })); }
    catch (failure) { setReviewError(message(failure)); }
  }
  const finalScore = result ?? quiz?.result ?? (quiz?.day === existing?.day ? existing : undefined);
  useEffect(() => {
    if (!ready || (weekly && userId && !generateWeekly)) return;
    let current = true;
    setError('');
    loadQuiz(userId, period, profile, mode).then((value) => { if (current) setQuiz(value); })
      .catch((failure: unknown) => { if (current) setError(message(failure)); });
    return () => { current = false; };
  }, [ready, userId, period, mode, profile, reload, generateWeekly]);

  async function finish() {
    if (!quiz) return;
    setWorking(true);
    setError('');
    try { setResult(await submitQuiz(userId, quiz, choices, mode)); onFinish(); }
    catch (failure) { setError(message(failure)); }
    finally { setWorking(false); }
  }

  const question = quiz?.questions[position];
  useEffect(() => {
    if (!quiz || finalScore || review) return;
    const currentQuestion=quiz.questions[position];
    if (!currentQuestion) return;
    const language=currentQuestion.kind==='hi'?'hi':'en';
    const cancelCurrent=prefetchSpeech(currentQuestion.prompt,language,.86,'quiz');
    // One next question only; the speech queue serializes model requests.
    const nextQuestion=quiz.questions[position+1];
    const cancelNext=nextQuestion ? prefetchSpeech(nextQuestion.prompt,nextQuestion.kind==='hi'?'hi':'en',.86,'quiz') : undefined;
    return () => {cancelCurrent();cancelNext?.();};
  }, [quiz,position,finalScore,review]);
  useEffect(() => () => stopSpeech(), []);
  const shownQuiz = review ?? quiz;
  const shownScore = review ? review.result : finalScore;
  const weak = [...new Set(shownQuiz?.questions.filter(item => shownScore?.answers[item.id] && shownScore.answers[item.id].selected !== shownScore.answers[item.id].correct).map(item => item.topic).filter(Boolean))];
  return <div className="detail quiz-page">
    <header className="quiz-hero"><div><p className="date-label"><ListChecks size={16} />{weekly ? 'Weekly review' : 'Daily practice'}</p>
      <h1>{weekly ? 'Weekly Test' : 'Daily Quiz'}</h1>
      <p>{weekly ? 'Review completed lessons with a personalized 30-question test.' : 'Ten common questions on language, general knowledge and everyday skills.'}</p></div>
      <div className="quiz-hero-art" aria-hidden="true"><span className="quiz-art-star"><Star size={24} fill="currentColor" /></span>
        <span className="quiz-art-card"><CircleHelp size={41} /><span className="quiz-art-face" /></span><Sparkles className="quiz-art-spark" size={29} /></div>
    </header>
    <div className="segments" role="group" aria-label="Quiz frequency">
      <button aria-pressed={!weekly} onClick={() => changeMode('daily')}>Daily Quiz</button>
      <button aria-pressed={weekly} onClick={() => changeMode('weekly')}>Weekly Test</button>
    </div>
    {error && <div className="notice error" role="alert">{error} {!quiz && <button className="text-button" onClick={() => setReload(reload + 1)}>Retry</button>}</div>}
    {userId && history.length > 0 && <label className="edition-select">History<select value={review?.day ?? ''} onChange={event => void viewReview(event.target.value)}>
      <option value="">Current {weekly ? 'week' : 'day'}</option>{history.map(item => <option key={item.day} value={item.day}>{item.day} · {item.total==null ? 'Revision' : `${item.score}/${item.total}`}</option>)}
    </select></label>}
    {userId && !review && !finalScore && (weekly || quiz) && <SkipOptionalActivity
      key={weekly ? period : quiz?.day} activity={weekly ? 'weekly_test' : 'daily_quiz'} edition={weekly ? period : quiz?.day}/>}
    {weekly && shownQuiz?.questions[0]?.skill==='recall' && <p>Course recall edition · based on your completed lessons.</p>}
    {reviewError && <p className="inline-error" role="alert">{reviewError}</p>}
    {weekly && userId && !generateWeekly && !review && <button className="button primary" onClick={() => setGenerateWeekly(true)}>Open this week’s test</button>}
    {!quiz && !review && !error && (!weekly || !userId || generateWeekly) && <p className="loading inline" role="status">{weekly && userId ? 'Preparing your weekly test…' : 'Loading questions…'}</p>}
    {shownQuiz && shownScore && <>
      <div className="quiz-result panel illustrated-quiz-result"><span className="result-icon"><Trophy size={31} /></span><h2>{shownScore.score} out of {shownScore.total}</h2><p>{shownQuiz.day} · {Math.round(shownScore.score * 100 / shownScore.total)}%</p></div>
      {weekly && weak.length > 0 && <div className="panel study-focus"><h3>Topics to revise</h3><p>{weak.join(" · ")}</p></div>}
      <div className="answer-review">{shownQuiz.questions.map((item) => {
        const answer = shownScore.answers[item.id];
        if (!answer) return null;
        const correct = answer.correct === answer.selected;
        return <article className="panel" key={item.id}><span className={'row-icon ' + (correct ? 'mint' : 'peach')}>{correct ? <Check size={19} /> : <X size={19} />}</span>
          <div><h3 lang={item.kind === 'hi' ? 'hi' : 'en'}>{item.prompt}</h3><SpeakButton text={`${item.prompt}. ${item.options.join('. ')}`} lang={item.kind === 'hi' ? 'hi' : 'en'} mode="quiz"/><p><strong>Correct answer</strong> {item.options[answer.correct]} <SpeakButton text={item.options[answer.correct]} lang={item.kind === 'hi' ? 'hi' : 'en'} mode="quiz"/></p>
            <p>{answer.explanation} <SpeakButton text={answer.explanation} lang={item.kind === 'hi' ? 'hi' : 'en'} label="Listen to explanation" mode="quiz"/></p><CurrentAffairsSource {...item} />{!correct && <p>Your answer was {item.options[answer.selected]}.</p>}</div></article>;
      })}</div>
    </>}
    {review?.revision && <div className="answer-review"><h2>Revision · {review.day}</h2>{review.questions.map(item =>
      <article className="panel" key={item.id}><div><h3>{item.prompt}</h3><SpeakButton text={`${item.prompt}. ${item.options.join(". ")}`} lang={item.kind === "hi" ? "hi" : "en"} mode="quiz"/><p><strong>Correct answer</strong> {item.options[item.answer ?? -1]}</p>
      <p>{item.explanation}</p><CurrentAffairsSource {...item}/></div></article>)}</div>}
    {quiz && question && !finalScore && !review && <section className="panel quiz-panel illustrated-quiz-panel">
      <div className="quiz-meta"><span><CircleHelp size={18} /> Question {position + 1} of {quiz.questions.length}</span>
        <span>{question.kind === 'hi' ? 'हिन्दी' : question.kind === 'en' ? 'English' : question.kind === 'gk' ? 'General knowledge' : 'Practical skills'}</span></div>
      <div className="progress-bar" role="progressbar" aria-label="Questions answered" aria-valuenow={Object.keys(choices).length} aria-valuemin={0} aria-valuemax={quiz.questions.length}>
        <i style={{ width: `${Object.keys(choices).length / quiz.questions.length * 100}%` }} /></div>
      <fieldset><legend lang={question.kind === 'hi' ? 'hi' : 'en'}>{question.prompt}</legend>
        <div className="listening-controls"><SpeakButton text={question.prompt} lang={question.kind === 'hi' ? 'hi' : 'en'} label="Listen to question" mode="quiz"/>
          <SpeakButton text={question.prompt} lang={question.kind === 'hi' ? 'hi' : 'en'} label="Listen slowly" rate={.68} mode="quiz"/></div>
        {question.options.map((option, index) => <div className="quiz-choice-row" key={index}><label className={'quiz-option' + (choices[question.id] === index ? ' selected' : '')}>
          <input type="radio" name={question.id} checked={choices[question.id] === index}
            onChange={() => setChoices({ ...choices, [question.id]: index })} />
          <span>{String.fromCharCode(65 + index)}</span><strong lang={question.kind === 'hi' ? 'hi' : 'en'}>{option}</strong>
        </label><SpeakButton text={option} lang={question.kind === 'hi' ? 'hi' : 'en'} label={`Hear option ${String.fromCharCode(65 + index)}`} rate={.78} mode="quiz"/></div>)}
      </fieldset>
      <div className="quiz-actions">
        <button className="button outline" disabled={position === 0 || working} onClick={() => setPosition(position - 1)}><ArrowLeft size={18} /> Previous</button>
        {position < quiz.questions.length - 1
          ? <button className="button primary" disabled={choices[question.id] === undefined} onClick={() => setPosition(position + 1)}>Next question <ArrowRight size={18} /></button>
          : <button className="button primary" disabled={working || Object.keys(choices).length !== quiz.questions.length} onClick={finish}>{working ? 'Submitting…' : weekly ? 'Submit test' : 'Submit quiz'} <Check size={18} /></button>}
      </div>
    </section>}
  </div>;
}
