import { useEffect, useState } from 'react';
import { supabase } from './api';
import { studyRpc } from './study';
import type { LearningPlan, Lesson, Level, Question, Result, Track } from './types';
import { message } from './ui';

const skills = ['reading','writing','speaking','listening','grammar','vocabulary'] as const;
type Skill = typeof skills[number];
type Band = {
  track: Track; level: Level; rank: number; met: boolean; unlocked: boolean; accessible: boolean;
  lessons: number; completed: number; listening: number;
  reading: number | null; writing: number | null; speaking: number | null; grammar: number | null; vocabulary: number | null;
  practice_lessons: { id: string; listening_done: boolean }[];
};
type Practice = { id: string; level: Level; skill: Skill; questions: Question[] };
const objectives: Record<Level, string> = {
  Beginner: 'Recognise sounds and words, introduce yourself, ask simple questions and understand short notices.',
  Foundation: 'Use everyday grammar, make polite requests, describe events and write clear short paragraphs.',
  Intermediate: 'Summarise texts, explain opinions, handle interviews and write structured messages.',
  Advanced: 'Build reasoned arguments, evaluate evidence and adapt your tone to an audience.',
  Master: 'Synthesise viewpoints, respond to complex objections and communicate with precision and nuance.',
};
const label = (value: string) => value[0].toUpperCase() + value.slice(1);
const passed = (band: Band, skill: Skill) => skill === 'listening' ? band.listening >= 2 : (band[skill] ?? 0) >= 80;

export function LevelProgress({ plan, lessons, open, refreshCourse }: {
  plan: LearningPlan; lessons: Lesson[]; open: (lesson: Lesson) => void; refreshCourse?: () => Promise<void>;
}) {
  const [bands, setBands] = useState<Band[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [practice, setPractice] = useState<Practice | null>(null);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [result, setResult] = useState<(Result & { percent: number }) | null>(null);
  async function refresh() {
    setError('');
    try {
      setBands(await studyRpc<Band[]>('study_level_path'));
      await refreshCourse?.();
    } catch (failure) { setError(message(failure)); }
  }
  useEffect(() => { void refresh(); }, [plan.language, plan.start_level, plan.target_level]);
  async function start(track: Track, skill: Skill) {
    setBusy(true); setError('');
    try {
      if (!supabase) throw new Error('Sign in for skill practice');
      const { data, error } = await supabase.functions.invoke('level-practice', { body: { track, skill } });
      if (error || !data?.questions) {
        let detail = data?.error;
        if (!detail && error && 'context' in error) {
          try { detail = (await (error.context as Response).json()).error; } catch { /* Use the generic error. */ }
        }
        throw new Error(detail || 'Practice is unavailable. Try again shortly.');
      }
      setPractice({ ...data, skill }); setPicks({}); setResult(null);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  async function submit() {
    if (!practice) return;
    setBusy(true); setError('');
    try {
      setResult(await studyRpc<Result & { percent: number }>('submit_level_practice', { attempt_key: practice.id, picks }));
      await refresh();
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  function revise(band: Band, skill: Skill) {
    const candidates = skill === 'listening' ? [...band.practice_lessons].sort((a,b) => Number(a.listening_done)-Number(b.listening_done)) : band.practice_lessons;
    const lesson = lessons.find(item => item.id === candidates[0]?.id);
    if (lesson) open(lesson);
  }
  return <section className="panel study-focus level-progress" aria-label="Level progression and extra practice">
    <div className="section-heading"><div><h2>Your level path</h2><p>Pass all six skills at your current level to unlock the next. Progress in English and Hindi is separate.</p></div>
      <button className="button outline compact" disabled={busy} onClick={() => void refresh()}>Refresh skills</button></div>
    <p>{plan.target_days} study days is your practice goal. You can advance sooner by passing proficiency, or keep practising after the goal.</p>
    {!bands && !error && <p role="status">Checking your current level…</p>}
    {bands && (['en','hi'] as const).map(track => {
      const path = bands.filter(band => band.track === track);
      const current = path.find(band => band.unlocked);
      if (!current) return null;
      const weak = skills.filter(skill => !passed(current,skill));
      return <div className="level-track" key={track}>
        <h3>{track === 'hi' ? 'हिन्दी' : 'English'} · {current.met ? 'Target achieved' : 'Current level: ' + current.level}</h3>
        <ol className="level-path">{path.map(band => <li key={band.level} aria-current={band.unlocked ? 'step' : undefined}>
          <strong>{band.level}</strong><span>{!band.accessible ? 'Locked · pass the previous level' : band.met ? 'Proficiency passed' : 'Build skill evidence'}</span>
          <p>{objectives[band.level]}</p>
          <small>{band.completed}/{band.lessons} published lessons completed</small>
          <details><summary>View syllabus</summary><ul>{lessons.filter(item => item.track === track && item.level === band.level).map(lesson =>
            <li key={lesson.id}>{lesson.title} · {lesson.minutes} min</li>)}</ul>{!band.lessons && <p>Lessons are being prepared.</p>}</details>
        </li>)}</ol>
        <div className="proficiency-bands">{skills.map(skill => <div key={skill}>
          <strong>{skill === 'listening' ? Math.min(2,current.listening) + '/2' : current[skill] === null ? '—' : current[skill] + '%'}</strong>
          <span>{label(skill)}</span><small>{passed(current,skill) ? 'Passed' : 'Needs practice'}</small>
        </div>)}</div>
        {weak.length > 0 && <div className="level-remediation"><h4>Extra practice for your next level</h4>
          {!current.practice_lessons.length && <p>Start the current lesson to build your skill evidence. Higher levels stay locked while more lessons are prepared.</p>}
          {weak.map(skill => <div className="level-practice-action" key={skill}>
            <span><strong>{label(skill)}</strong><small>{skill === 'listening' ? 'Complete listening checks in two different lessons.' : skill === 'speaking' ? 'Get 80% in pronunciation, fluency and content.' : skill === 'writing' ? 'Submit a written response and pass with 80% or higher.' : 'Pass a fresh five-question test with at least 4 correct.'}</small></span>
            <button className="button outline" disabled={busy || !current.practice_lessons.length} onClick={() => {
              if (skill === 'reading' || skill === 'grammar' || skill === 'vocabulary') void start(track,skill);
              else revise(current,skill);
            }}>{busy ? 'Please wait…' : 'Practise ' + skill}</button>
          </div>)}
        </div>}
        {current.met && <p role="status">All six skills passed at {current.level}. Your study goal and demonstrated proficiency are tracked separately.</p>}
      </div>;
    })}
    {practice && <div className="level-practice-quiz"><h3>{practice.level} · {label(practice.skill)} practice</h3>
      {practice.questions.map((question,index) => <fieldset key={question.id} disabled={busy || Boolean(result)}>
        <legend>{index+1}. {question.prompt}</legend>
        {question.options.map((option,choice) => <label key={choice}><input type="radio" name={practice.id+question.id} checked={picks[question.id] === choice}
          onChange={() => setPicks(current => ({ ...current, [question.id]: choice }))}/>{option}</label>)}
        {result && <p>{result.answers[question.id].selected === result.answers[question.id].correct ? 'Correct. ' : 'Review: '}
          {question.options[result.answers[question.id].correct]} · {result.answers[question.id].explanation}</p>}
      </fieldset>)}
      {result ? <><p role="status">{result.percent}% · {result.percent >= 80 ? 'Skill passed. Your level path has been updated.' : 'Review the explanations, then try fresh practice for this skill.'}</p>
        <button className="button outline" onClick={() => setPractice(null)}>Back to level path</button></> : <button className="button primary" disabled={busy || practice.questions.some(question => picks[question.id] === undefined)} onClick={() => void submit()}>{busy ? 'Checking…' : 'Check answers'}</button>}
    </div>}
    {error && <p className="inline-error" role="alert">{error}</p>}
    <small>Writing and speaking need 80% or higher; listening needs two checks. Reading, grammar and vocabulary each need five graded questions with 80% or higher. New practice tests can improve these scores.</small>
  </section>;
}
