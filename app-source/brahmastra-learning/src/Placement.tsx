import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, Check, Clock3 } from 'lucide-react';
import { levels, type Level, type Track } from './types';
import { placementQuestions, recommendLevel, type CheckQuestion } from './placement';
import { message, SpeakButton } from './ui';
import { supabase } from './api';

const descriptions: Record<Level, [string, string]> = {
  Beginner: ['Build basic sentences and everyday vocabulary.', 'सरल वाक्य और रोज़मर्रा के शब्द सीखें।'],
  Foundation: ['Practise common situations and clear requests.', 'रोज़मर्रा की स्थितियों में बोलना और लिखना सीखें।'],
  Intermediate: ['Summarise ideas and describe your experiences.', 'विचारों का सार और अपने अनुभव बताना सीखें।'],
  Advanced: ['Make a reasoned argument and give useful feedback.', 'तर्क रखना और उपयोगी प्रतिक्रिया देना सीखें।'],
  Master: ['Handle objections and adapt your message to readers.', 'आपत्तियों का जवाब दें और श्रोता के अनुसार भाषा बदलें।'],
};

export function Placement({ initialTrack, initialLevel, signedIn, onSave, onSignIn }: {
  initialTrack: Track; initialLevel?: Level; signedIn: boolean;
  onSave: (track: Track, level: Level) => Promise<void>; onSignIn: () => void;
}) {
  const [track, setTrack] = useState(initialTrack);
  const [stage, setStage] = useState<'start' | 'test' | 'result' | 'choose'>('start');
  const [picked, setPicked] = useState<Level>(initialLevel ?? 'Beginner');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [generated,setGenerated] = useState<CheckQuestion[] | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [opening,setOpening] = useState(false);
  useEffect(() => () => { pending.current?.abort(); }, []);
  const questions = generated ?? placementQuestions[track];
  async function start() {
    setOpening(true); setGenerated(null);
    const controller = new AbortController();
    pending.current = controller;
    try {
      if (signedIn && supabase) {
        const result = await supabase.functions.invoke('learning-planner', {
          body: { purpose: 'placement', track }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(50000)]),
        });
        if (Array.isArray(result?.data?.questions) && result.data.questions.length===10) setGenerated(result.data.questions);
      }
    } catch {
      // The bundled check is available when AI preparation is interrupted.
    } finally {
      pending.current = null;
      setAnswers([]);setIndex(0);setStage('test');setOpening(false);
    }
  }
  const question = questions[index];
  const language = track === 'hi' ? 1 : 0;
  const correctCount = questions.filter((item, position) => item.correct === answers[position]).length;

  function changeTrack(next: Track) {
    setTrack(next);
    setPicked(next === initialTrack ? initialLevel ?? 'Beginner' : 'Beginner');
    setAnswers([]);
    setIndex(0);
  }

  function advance() {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
    } else {
      setPicked(recommendLevel(track, answers, questions));
      setStage('result');
    }
  }

  async function save(level: Level) {
    setError('');
    setSaving(true);
    try { await onSave(track, level); }
    catch (error) { setError(message(error)); }
    finally { setSaving(false); }
  }

  return <div className="detail placement-flow">
    <div className="intro"><p className="date-label"><Compass size={17} /> Start learning</p><h1>Find your starting level</h1>
      <p>Choose English or Hindi, then take a short check or pick the level you want.</p>
    </div>
    {stage === 'start' && <section className="panel placement-panel">
      <h2>Which language do you want to practise?</h2>
      <div className="segments" role="group" aria-label="Placement language">
        <button aria-pressed={track === 'en'} disabled={opening} onClick={() => changeTrack('en')}>English</button>
        <button lang="hi" aria-pressed={track === 'hi'} disabled={opening} onClick={() => changeTrack('hi')}>हिन्दी</button>
      </div>
      <p className="placement-time"><Clock3 size={16} /> 10 questions · About 5 minutes</p>
      <div className="device-actions">
        <button className="button primary" disabled={opening} onClick={() => void start()}>{opening?'Preparing questions…':'Start level check'} <ArrowRight size={17} /></button>
        {opening && <button className="text-button" type="button" onClick={() => pending.current?.abort()}>Use standard check now</button>}
        <button className="button outline" disabled={opening} onClick={() => setStage('choose')}>Choose my level</button>
      </div>
      {!signedIn && <p className="placement-note">Guest progress stays on this device. <button className="text-button" onClick={onSignIn}>Sign in to sync</button></p>}
    </section>}
    {stage === 'test' && <section className="panel quiz-panel">
      <div className="quiz-meta"><span>Question {index + 1} of {questions.length}</span><span>{track === 'en' ? 'English' : 'हिन्दी'}</span></div>
      <div className="progress-bar" role="progressbar" aria-label="Questions answered" aria-valuenow={answers.length} aria-valuemin={0} aria-valuemax={questions.length}>
        <i style={{width: `${answers.length * 100 / questions.length}%`}} /></div>
      <fieldset><legend lang={track}>{question.prompt}</legend><div className="listening-controls"><SpeakButton text={question.prompt} lang={track === 'hi' ? 'hi' : 'en'} label="Listen to question"/>
          <SpeakButton text={question.prompt} lang={track === 'hi' ? 'hi' : 'en'} label="Listen slowly" rate={.68}/></div>
        {question.choices.map((choice, choiceIndex) => <div className="quiz-choice-row" key={choice}><label className={'quiz-option' + (answers[index] === choiceIndex ? ' selected' : '')} lang={track}>
          <input type="radio" name={`placement-${index}`} checked={answers[index] === choiceIndex} onChange={() => setAnswers(previous => {
            const next = [...previous];
            next[index] = choiceIndex;
            return next;
          })} />
          <span>{String.fromCharCode(65 + choiceIndex)}</span><strong>{choice}</strong>
        </label><SpeakButton text={choice} lang={track === 'hi' ? 'hi' : 'en'} label={`Hear option ${String.fromCharCode(65 + choiceIndex)}`} rate={.78}/></div>)}
      </fieldset>
      <div className="quiz-actions">
        <button className="button outline" onClick={() => index ? setIndex(index - 1) : setStage('start')}><ArrowLeft size={17} /> {index ? 'Previous' : 'Back'}</button>
        <button className="button primary" disabled={answers[index] === undefined} onClick={advance}>{index + 1 === questions.length ? 'See my level' : 'Next question'} <ArrowRight size={17} /></button>
      </div>
    </section>}
    {stage === 'result' && <section className="panel placement-panel">
      <p className="date-label">Suggested starting level</p><h2>{picked}</h2><p lang={track}>{descriptions[picked][language]}</p>
      <p className="placement-note">{correctCount} of {questions.length} correct. Your starting level is based on the first skill group that needs practice. You can choose another level anytime.</p>
      <div className="device-actions">
        <button className="button primary" disabled={saving} onClick={() => void save(picked)}><Check size={17} /> {saving ? 'Saving…' : 'Start at this level'}</button>
        <button className="button outline" disabled={saving} onClick={() => setStage('choose')}>Choose another level</button>
      </div>
    </section>}
    {stage === 'choose' && <section className="panel placement-panel">
      <fieldset><legend>Choose your starting level</legend>
        {levels.map(level => <label className={'placement-option' + (picked === level ? ' selected' : '')} key={level}>
          <input type="radio" name="starting-level" checked={picked === level} onChange={() => setPicked(level)} />
          <span><strong>{level}</strong><small lang={track}>{descriptions[level][language]}</small></span>
        </label>)}
      </fieldset>
      <div className="device-actions">
        <button className="button primary" disabled={saving} onClick={() => void save(picked)}>{saving ? 'Saving…' : 'Start at this level'} <ArrowRight size={17} /></button>
        <button className="text-button" disabled={saving} onClick={() => setStage('start')}>Change language</button>
      </div>
    </section>}
    {error && <p className="notice error" role="alert">{error}</p>}
  </div>;
}
