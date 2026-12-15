import { useEffect, useState, type FormEvent } from 'react';
import { studyRpc } from './study';
import { message, SpeakButton } from './ui';

type Word = { word: string; meaning: string; example: string; clue: string; position: number };
type State = { completed: number; attempts_today: number; words: Word[] };
type Result = { score: number; passed: boolean; completed: number; attempts_today: number;
  answers: { position: number; correct: boolean; word: string }[] };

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
      setResult(graded); setPhase('result');
      await reload();
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  const completed = state?.completed ?? 0;
  const letter = String.fromCharCode(65 + Math.floor(completed / 20));
  const level = completed % 20 + 1;
  return <section className="journey-page"><header className="intro"><h1>Daily Words</h1>
    <p>Learn English words with Hindi meanings. Write the English words from memory to pass.</p></header>
    {error && <p className="notice error" role="alert">{error}</p>}
    {!state && !error && <p role="status">Loading words…</p>}
    {state && completed >= 520 && <div className="panel"><h2>All A–Z levels complete</h2></div>}
    {state && completed < 520 && <>
      <div className="panel study-focus"><h2>{letter} · Level {level} of 20</h2>
        <p>{completed} of 520 levels passed · {state.attempts_today} of 3 tests used today</p>
        <p>Pass with at least 9 of 10 correct. After three tests, return tomorrow.</p></div>
      {phase === 'study' && <><div className="daily-cards">{state.words.map(word => <article key={word.position} className="panel vocabulary-card">
        <div className="panel-title"><h2>{word.word}</h2><SpeakButton text={word.word} lang="en" label="Listen to English word"/></div>
        <p lang="hi" className="vocabulary-meaning">{word.meaning}</p>
        {word.example && <p>{word.example}</p>}
      </article>)}</div>
        <p>Word meanings adapted from Indic-English Dictionary, CC BY 4.0. <a href="https://github.com/avikalpa/indic-english-dictionary">Source and attribution</a>.</p>
        <button className="button primary" disabled={state.words.length !== 10 || state.attempts_today >= 3} onClick={() => {
          setAnswers(Array(10).fill('')); setPhase('test'); window.scrollTo(0,0);
        }}>Start test</button></>}
      {phase === 'test' && <form className="panel study-focus" onSubmit={submit}><h2>{letter} · Level {level} test</h2>
        <p>Write each English word from its Hindi meaning. The studied words are hidden.</p>
        {state.words.map((word,index) => <label className="edition-select" key={word.position}>
          {index+1}. <span lang="hi">{word.meaning}</span>{word.clue && <small>{word.clue}</small>}
          <input required lang="en" autoComplete="off" maxLength={80} value={answers[index]} onChange={event => {
            const next = [...answers]; next[index] = event.target.value; setAnswers(next);
          }}/></label>)}
        <button className="button primary" disabled={busy}>{busy ? 'Checking…' : 'Check answers'}</button></form>}
      {phase === 'result' && result && <div className="panel study-focus"><h2>{result.score}/10 · {result.passed ? 'Passed' : 'Try again'}</h2>
        <ul>{result.answers.map(item => <li key={item.position}>{item.position}. {item.correct ? 'Correct' : `Correct word: ${item.word}`}</li>)}</ul>
        <button className="button primary" onClick={() => { setPhase('study'); setResult(undefined); window.scrollTo(0,0); }}>
          {result.passed ? 'Next level' : result.attempts_today < 3 ? 'Study again' : 'Return tomorrow'}
        </button></div>}
    </>}
  </section>;
}
