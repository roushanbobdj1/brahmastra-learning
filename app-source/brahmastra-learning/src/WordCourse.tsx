import { UiText } from './learnerLanguage';
import { playSound } from './appSound';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, CheckCircle2, CircleHelp, LockKeyhole, RotateCcw, Sparkles, Star, Trophy, X } from 'lucide-react';
import { studyRpc } from './study';
import { message } from './ui';
import './word-course.css';

type Word = { word: string; meaning: string; example: string; clue: string; position: number };
type State = { completed: number; attempts_today: number; words: Word[] };
type Result = { score: number; passed: boolean; completed: number; attempts_today: number;
  answers: { position: number; correct: boolean; word: string }[] };

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function WordBuddy({ mood = 'happy' }: { mood?: 'happy' | 'thinking' | 'celebrate' }) {
  return <div className={`word-buddy ${mood}`} aria-hidden="true">
    <span className="buddy-spark one">✦</span><span className="buddy-spark two">✳</span>
    <div className="buddy-body"><div className="buddy-eye left"/><div className="buddy-eye right"/><div className="buddy-mouth"/>
      <span className="buddy-cheek left"/><span className="buddy-cheek right"/></div>
    <div className="buddy-feet"><i/><i/></div>
  </div>;
}

export function WordCourse() {
  const [state, setState] = useState<State>();
  const [phase, setPhase] = useState<'study' | 'test' | 'result'>('study');
  const [answers, setAnswers] = useState<string[]>(Array(10).fill(''));
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function reload() {
    setError('');
    try { setState(await studyRpc<State>('word_course_state')); }
    catch (failure) { setError(message(failure)); }
  }
  useEffect(() => { void reload(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const graded = await studyRpc<Result>('word_course_grade', { picks: answers });
      setResult(graded); setPhase('result'); playSound(graded.passed ? 'pass' : 'retry');
      await reload();
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  const completed = state?.completed ?? 0;
  const letterIndex = Math.min(25, Math.floor(completed / 20));
  const letter = alphabet[letterIndex];
  const level = completed % 20 + 1;
  const attemptsLeft = Math.max(0, 3 - (state?.attempts_today ?? 0));
  const answered = answers.filter(answer => answer.trim()).length;

  return <section className="word-course">
    <header className="word-hero">
      <div className="word-hero-copy"><span className="word-hero-kicker"><Sparkles size={16}/> <UiText text={"YOUR WORD ADVENTURE"}/></span>
        <h1><UiText text={"Daily Words"}/><span className="word-hero-star" aria-hidden="true">✦</span></h1>
        <p><UiText text={"Meet ten words, remember their Hindi meanings, then write the English words from memory."}/></p>
      </div>
      <WordBuddy mood={phase === 'test' ? 'thinking' : phase === 'result' && result?.passed ? 'celebrate' : 'happy'}/>
      <span className="word-hero-shape one"/><span className="word-hero-shape two"/>
    </header>

    {error && <div className="word-alert" role="alert"><CircleHelp size={20}/><span>{error}</span><button type="button" onClick={() => void reload()}><UiText text={"Retry"}/></button></div>}
    {!state && !error && <div className="word-loading" role="status"><UiText text={"Opening your word adventure…"}/></div>}

    {state && <>
      <div className="word-overview">
        <div className="word-current"><span className="word-current-letter">{completed >= 520 ? '★' : letter}</span>
          <div><span className="word-small-label">{<UiText text={completed >= 520 ? 'COURSE COMPLETE' : 'YOUR CURRENT LETTER'}/>}</span>
            <strong>{<UiText text={completed >= 520 ? 'A–Z mastered!' : `${letter} · Level ${level} of 20`}/>}</strong>
            <span>{completed} of 520 levels complete</span></div></div>
        <div className="word-attempts"><span className="word-small-label"><UiText text={"TODAY’S TESTS"}/></span>
          <div className="word-attempt-icons" aria-label={`${attemptsLeft} of 3 tests remaining`}>
            {[0,1,2].map(index => <span key={index} className={index < attemptsLeft ? 'available' : 'used'} aria-hidden="true">{index < attemptsLeft ? '✦' : '·'}</span>)}
          </div><span>{<UiText text={attemptsLeft ? `${attemptsLeft} left today` : 'Come back tomorrow'}/>}</span></div>
      </div>

      <section className="word-map" aria-label="A to Z course progress"><div className="word-section-heading">
        <div><span className="word-small-label"><UiText text={"THE ALPHABET TRAIL"}/></span><h2><UiText text={"Find your place"}/></h2></div>
        <span className="word-map-count">{Math.min(26, Math.floor(completed / 20))}/26 <UiText text="letters"/></span>
      </div><div className="word-alphabet" role="list">
        {Array.from(alphabet, (item,index) => <div role="listitem" key={item}
          className={`word-letter ${index < Math.floor(completed / 20) ? 'done' : index === letterIndex && completed < 520 ? 'current' : 'locked'}`}
          aria-label={`${item}, ${index < Math.floor(completed / 20) ? 'completed' : index === letterIndex && completed < 520 ? `current, level ${level}` : 'locked'}`}>
          {item}{index < Math.floor(completed / 20) && <Check size={12} aria-hidden="true"/>}
        </div>)}
      </div></section>

      {completed >= 520 ? <section className="word-finish"><Trophy size={44}/><h2><UiText text={"Every letter. Every level."}/></h2>
        <p><UiText text={"You completed the entire A–Z word adventure."}/></p></section> : <>
        <div className="word-level-track"><div className="word-section-heading"><div>
          <span className="word-small-label">{letter} CHAPTER</span><h2><UiText text={"Level trail"}/></h2></div><span>{Math.min(20, completed % 20)}/20 completed</span></div>
          <div className="word-level-dots" aria-label={`${letter} chapter, level ${level} of 20`}>
            {Array.from({ length: 20 }, (_, index) => <span key={index} className={index < completed % 20 ? 'done' : index === level - 1 ? 'current' : 'locked'}
              aria-label={`Level ${index + 1}, ${index < completed % 20 ? 'completed' : index === level - 1 ? 'current' : 'locked'}`}>
              {index < completed % 20 ? <Check size={14}/> : index === level - 1 ? index + 1 : <LockKeyhole size={12}/>}
            </span>)}
          </div></div>

        {phase === 'study' && <section className="word-chapter"><div className="word-section-heading">
          <div><span className="word-small-label"><UiText text={"STEP 1 · LEARN"}/></span><h2><UiText text={"Meet your 10 words"}/></h2></div>
          <span className="word-sticker">✎ &nbsp; Read & remember</span></div>
          <div className="word-cards">{state.words.map((word,index) => <article key={word.position} className="word-card" style={{ animationDelay: `${index * 35}ms` }}>
            <span className="word-card-number">{String(index+1).padStart(2,'0')}</span>
            <div className="word-card-main"><h3>{word.word}</h3><p lang="hi">{word.meaning}</p></div>
            {word.example && <p className="word-example">{word.example}</p>}
          </article>)}</div>
          <div className="word-action-box"><div><span className="word-small-label"><UiText text={"STEP 2 · WRITE"}/></span>
            <h3><UiText text={"Ready to remember?"}/></h3><p><UiText text={"Write all ten English words. Get 9 right to unlock the next level."}/></p></div>
            <button className="word-action-button" disabled={state.words.length !== 10 || !attemptsLeft} onClick={() => {
              setAnswers(Array(10).fill('')); setPhase('test'); window.scrollTo(0,0);
            }}><UiText text={"Start test"}/> <ArrowRight size={19}/></button></div>
          <p className="word-credit">Meanings adapted from Indic-English Dictionary, CC BY 4.0. <a href="https://github.com/avikalpa/indic-english-dictionary"><UiText text={"Source and attribution"}/></a>.</p>
        </section>}

        {phase === 'test' && <form className="word-test" onSubmit={submit}><div className="word-section-heading">
          <div><span className="word-small-label"><UiText text={"STEP 2 · RECALL"}/></span><h2>{letter} · Level {level} test</h2></div>
          <span className="word-sticker">{answered}/10 <UiText text="answered"/></span></div>
          <p className="word-test-intro"><UiText text={"The English words are hidden. Write the word that matches each Hindi meaning and clue."}/></p>
          <div className="word-test-progress" role="progressbar" aria-label="Answers entered" aria-valuemin={0} aria-valuemax={10} aria-valuenow={answered}><i style={{ width: `${answered * 10}%` }}/></div>
          <div className="word-questions">{state.words.map((word,index) => <label className="word-question" key={word.position}>
            <span className="word-question-number">{String(index+1).padStart(2,'0')}</span>
            <span className="word-question-copy"><strong lang="hi">{word.meaning}</strong>{word.clue && <small>{word.clue}</small>}</span>
            <input required lang="en" autoComplete="off" spellCheck={false} maxLength={80} placeholder="English word" value={answers[index]} onChange={event => {
              const next = [...answers]; next[index] = event.target.value; setAnswers(next);
            }}/></label>)}</div>
          <div className="word-test-actions"><button type="button" className="word-quiet-button" disabled={busy} onClick={() => setPhase('study')}><UiText text={"Back to words"}/></button>
            <button className="word-action-button" disabled={busy || answered !== 10}>{<UiText text={busy ? 'Checking…' : 'Check answers'}/>} <ArrowRight size={19}/></button></div>
        </form>}

        {phase === 'result' && result && <section className={`word-result ${result.passed ? 'passed' : 'retry'}`}>
          <div className="word-result-top"><span className="word-result-icon">{result.passed ? <Star size={32} fill="currentColor"/> : <RotateCcw size={30}/>}</span>
            <div><span className="word-small-label">{<UiText text={result.passed ? 'LEVEL COMPLETE' : 'KEEP PRACTISING'}/>}</span>
              <h2>{result.score}/10 <UiText text="correct"/></h2><p>{<UiText text={result.passed ? 'The next level is unlocked!' : 'Review the words and try again when you’re ready.'}/>}</p></div></div>
          <div className="word-result-list">{result.answers.map(item => <div key={item.position} className={item.correct ? 'correct' : 'incorrect'}>
            {item.correct ? <CheckCircle2 size={18}/> : <X size={18}/>}<span>{String(item.position).padStart(2,'0')}</span>
            <strong>{item.correct ? 'Correct' : item.word}</strong></div>)}</div>
          <button className="word-action-button" onClick={() => { setPhase('study'); setResult(undefined); window.scrollTo(0,0); }}>
            {result.passed ? 'Next level' : result.attempts_today < 3 ? 'Study again' : 'Return tomorrow'} <ArrowRight size={19}/>
          </button>
        </section>}
      </>}
    </>}
  </section>;
}
