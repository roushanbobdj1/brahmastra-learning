import { useEffect, useState } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { studyRpc } from './study';
import { message } from './ui';

export type PracticeItem = {
  id: string; type: 'mcq' | 'fill' | 'matching' | 'arrangement' | 'translation' | 'meaning';
  language: 'en' | 'hi'; prompt: string; options?: string[];
  left?: string[]; right?: string[]; tiles?: string[];
};
export type Feedback = { correct: boolean; solution?: unknown; explanation: string; revision: string };
export type PracticeOverview = {
  placed: boolean; step: number; level: string; today: string; last_advanced: string | null;
  learning_day?: number; completed_days?: number;
  placement: null | { items: PracticeItem[]; answers: Record<string,Feedback>; score: number | null; result_level: string | null };
  attempt: null | { id: string; step: number; started_on?: string; items: PracticeItem[]; answers: Record<string,Feedback>;
    score: number | null; passed: boolean | null; finished: boolean };
};

export function Practice({ overview, reload, placement = false }: {
  overview: PracticeOverview; reload: () => Promise<void>; placement?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [matches, setMatches] = useState<Record<string,string>>({});
  const active = placement ? overview.placement : overview.attempt;
  const items = active?.items ?? [];
  const answers = active?.answers ?? {};
  const [position, setPosition] = useState(() => {
    const first = items.findIndex(item => !answers[item.id]);
    return first < 0 ? items.length : first;
  });
  const sessionKey = placement ? `placement:${items[0]?.id ?? ''}` : `practice:${overview.attempt?.id ?? ''}`;
  useEffect(() => {
    const first = items.findIndex(item => !answers[item.id]);
    setPosition(first < 0 ? items.length : first);
  }, [sessionKey]);
  const index = position;
  const current = items[index];
  const feedback = current && answers[current.id];
  useEffect(() => { setDraft(''); setChosen([]); setMatches({}); }, [current?.id]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await action(); await reload(); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  if (!active && !placement && overview.step > 150) return <section className="panel study-focus">
    <h1>Practice path complete</h1>
    <p>You’ve passed all your assigned steps.</p>
  </section>;
  if (!active) return <section className="panel study-focus">
    <h1>{placement ? 'Level check' : 'Today Goal'}</h1>
    <p>{placement ? 'Answer 10 questions at your selected level. Your work is saved across devices.'
      : `Step ${overview.step} · ${overview.level}. One question per study minute, with no timer. Missed days never skip this step.`}</p>
    <button className="button primary" disabled={busy} onClick={() => void run(() => studyRpc(placement ? 'begin_placement' : 'begin_practice'))}>
      {busy ? 'Preparing…' : placement ? 'Start level check' : 'Continue'} <ArrowRight size={17}/></button>
    {error && <p className="inline-error" role="alert">{error}</p>}
  </section>;
  if (!placement && 'finished' in active && active.finished) return <section className="panel study-focus">
    <h1>{active.passed ? 'Step passed' : 'Try this step again'}</h1>
    <p>{active.score}/{active.items.length} correct · {active.passed ? 'Your next step appears on your next study day.' : 'You can retry today with a fresh mix.'}</p>
    {!active.passed && <button className="button primary" disabled={busy} onClick={() => void run(() => studyRpc('begin_practice'))}><RotateCcw size={17}/> Retry step</button>}
    {error && <p className="inline-error" role="alert">{error}</p>}
  </section>;
  if (index >= items.length) return <section className="panel study-focus">
    <h1>{placement ? 'Level check complete' : 'All questions answered'}</h1>
    <p>{placement ? `${overview.placement?.score ?? 0}/10 correct · Starting at ${overview.placement?.result_level ?? overview.level}` : 'Submit to see your score.'}</p>
    {!placement && <button className="button primary" disabled={busy} onClick={() => void run(() => studyRpc('finish_practice', { attempt_id: overview.attempt?.id }))}>Submit practice <Check size={17}/></button>}
    {error && <p className="inline-error" role="alert">{error}</p>}
  </section>;

  async function submit() {
    if (!current) return;
    const value = current.type === 'matching' ? matches : current.type === 'arrangement' ? chosen : draft;
    await run(() => studyRpc(placement ? 'answer_placement' : 'answer_practice', placement
      ? { question_id: current.id, response: { value } }
      : { attempt_id: overview.attempt?.id, question_id: current.id, response: { value } }));
  }
  return <section className="panel quiz-panel" lang={current.language}>
    <div className="quiz-meta"><span>Question {index + 1} of {items.length}</span><span>{current.language === 'hi' ? 'हिन्दी' : 'English'}</span></div>
    <div className="progress-bar" role="progressbar" aria-label="Questions answered" aria-valuenow={Object.keys(answers).length} aria-valuemin={0} aria-valuemax={items.length}>
      <i style={{ width: `${Object.keys(answers).length / items.length * 100}%` }}/></div>
    <h2 style={{ whiteSpace: 'pre-wrap' }}>{current.prompt}</h2>
    {current.type === 'mcq' && <div className="form-stack">{current.options?.map(option =>
      <label className={'quiz-option' + (draft === option ? ' selected' : '')} key={option}>
        <input type="radio" name={current.id} value={option} checked={draft === option} onChange={() => setDraft(option)}/><strong>{option}</strong>
      </label>)}</div>}
    {['fill','translation','meaning'].includes(current.type) && <label>Your answer<input value={draft} onChange={event => setDraft(event.target.value)} autoComplete="off"/></label>}
    {current.type === 'matching' && <div className="form-stack">{current.left?.map(left => <label key={left}>{left}
      <select value={matches[left] ?? ''} onChange={event => setMatches(value => ({...value,[left]:event.target.value}))}>
        <option value="">Choose a match</option>{current.right?.map(right => <option key={right} value={right}>{right}</option>)}
      </select></label>)}</div>}
    {current.type === 'arrangement' && <div className="form-stack">
      <p>{chosen.join(' → ') || 'Choose the parts in order.'}</p>
      {(current.tiles ?? []).map((tile, tileIndex) =>
        <button className="button outline" key={tileIndex} disabled={chosen.includes(tile)} onClick={() => setChosen(value => [...value,tile])}>{tile}</button>)}
      <button className="text-button" onClick={() => setChosen([])}>Clear</button>
    </div>}
    {feedback && <div className="notice" role="status"><strong>{feedback.correct ? 'Correct' : 'Review this answer'}</strong><p>{feedback.explanation}</p><small>{feedback.revision}</small></div>}
    {feedback ? <button className="button primary" onClick={() => setPosition(index + 1)}>Continue <ArrowRight size={17}/></button>
      : <button className="button primary" disabled={busy || (current.type === 'matching' ? Object.keys(matches).length !== current.left?.length
        : current.type === 'arrangement' ? chosen.length !== current.tiles?.length : !draft.trim())}
        onClick={() => void submit()}>{busy ? 'Saving…' : 'Check answer'} <ArrowRight size={17}/></button>}
    {error && <p className="inline-error" role="alert">{error}</p>}
  </section>;
}
