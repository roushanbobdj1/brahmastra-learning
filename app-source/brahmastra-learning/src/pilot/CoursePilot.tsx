import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock3, LockKeyhole } from 'lucide-react';
import { SpeakButton } from '../ui';
import { stopSpeech } from '../speech';
import { supabase } from '../api';
import type { Day, PilotModule, Question } from './curriculum';
import { answerMatches, masteryLength, modules, requiredScore } from './modules';
import './pilot.css';

type Duration = 10 | 30;
type Progress = Record<string, number>;
type CourseLength = 30 | 60 | 90;
type Preferences = { moduleId: string; duration: Duration; entry?: number; length?: CourseLength };
type Phase = 'learn' | 'practice' | 'mastery' | 'result';

const defaults: Preferences = { moduleId: 'en-b1', duration: 10, entry: 0, length: 30 };
const levels = ['Beginner', 'Foundation', 'Intermediate', 'Advanced', 'Master'];
const modulesPerLevel = 5;
const daysPerModule = 6;
const courseLengths: CourseLength[] = [30, 60, 90];

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; }
  catch { return fallback; }
}

function write<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* Keep the current session usable when browser storage is unavailable. */ }
}

function completedDays(progress: Progress, module: PilotModule) {
  const count = progress[module.id];
  return Number.isInteger(count) ? Math.max(0, Math.min(count, module.days.length)) : 0;
}

function mergeProgress(...sources: Progress[]): Progress {
  const merged: Progress = {};
  for (const source of sources) for (const module of modules) {
    const value = source[module.id];
    if (Number.isInteger(value) && value > 0) merged[module.id] = Math.max(merged[module.id] ?? 0, Math.min(value, 6));
  }
  return merged;
}

export default function CoursePilot({ userId }: { userId?: string }) {
  const storage = 'brahmastra-course-pilot-v1:' + (userId ?? 'guest');
  const [preferences, setPreferences] = useState(() => read(storage + ':preferences', defaults));
  const [progress, setProgress] = useState(() => read<Progress>(storage + ':progress', {}));
  const progressRef = useRef(progress);
  const [cloudReady, setCloudReady] = useState(!userId || !supabase);
  const [syncError, setSyncError] = useState(false);
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const requested = modules.find(candidate => candidate.id === preferences.moduleId) ?? modules[0];
  const track = requested.track;
  const trackModules = modules.filter(candidate => candidate.track === track);
  const previousEntry = Math.floor(trackModules.indexOf(requested) / modulesPerLevel);
  const savedEntry = preferences.entry ?? previousEntry;
  const entry = Number.isInteger(savedEntry) && savedEntry >= 0 && savedEntry < levels.length ? savedEntry : previousEntry;
  const availableLengths = courseLengths.filter(length => length <= (levels.length - entry) * 30);
  const length = availableLengths.includes(preferences.length ?? 30) ? preferences.length ?? 30 : availableLengths.at(-1)!;
  const plan = trackModules.slice(entry * modulesPerLevel, entry * modulesPerLevel + length / daysPerModule);
  const unlockedCount = plan.findIndex(candidate => completedDays(progress, candidate) < daysPerModule);
  const accessible = unlockedCount === -1 ? plan.length : unlockedCount + 1;
  const modulePosition = plan.findIndex(candidate => candidate.id === requested.id);
  const position = modulePosition >= 0 && modulePosition < accessible ? modulePosition : accessible - 1;
  const module = plan[position];
  const duration = preferences.duration === 30 ? 30 : 10;
  const completed = completedDays(progress, module);
  const planCompleted = plan.reduce((sum, candidate) => sum + completedDays(progress, candidate), 0);
  useEffect(() => {
    if (!cloudReady) return;
    write(storage + ':preferences', preferences);
    if (userId && supabase && !syncError) {
      void supabase.from('course_plan_preferences').upsert({ user_id: userId, module_id: preferences.moduleId,
        duration: preferences.duration, entry_level: preferences.entry ?? 0, course_length: preferences.length ?? 30,
        updated_at: new Date().toISOString() }, { onConflict: 'user_id' }).then(({ error }) => { if (error) setSyncError(true); });
    }
  }, [preferences, storage, userId, cloudReady, syncError]);

  useEffect(() => {
    if (!userId || !supabase) return;
    const client = supabase;
    let active = true;
    let busy = false;
    let planInitialized = false;
    async function sync(initial = false) {
      if (busy) return;
      busy = true;
      try {
        const [days, planResult] = await Promise.all([
          client.from('course_day_progress').select('module_id,completed_days').eq('user_id', userId),
          initial ? client.from('course_plan_preferences').select('module_id,duration,entry_level,course_length').eq('user_id', userId).maybeSingle() : Promise.resolve(null),
        ]);
        if (days.error) throw days.error;
        if (planResult?.error) throw planResult.error;
        if (!active) return;
        const remote = Object.fromEntries((days.data ?? []).map(row => [row.module_id, row.completed_days]));
        const merged = mergeProgress(remote, read<Progress>(storage + ':progress', {}), progressRef.current);
        const pending = Object.entries(merged).filter(([id, count]) => count > (remote[id] ?? 0));
        if (pending.length) {
          const upload = await client.from('course_day_progress').upsert(pending.map(([module_id, completed_days]) =>
            ({ user_id: userId, module_id, completed_days })), { onConflict: 'user_id,module_id' });
          if (upload.error) throw upload.error;
        }
        if (!active) return;
        progressRef.current = mergeProgress(progressRef.current, merged);
        setProgress(progressRef.current);
        write(storage + ':progress', progressRef.current);
        if (initial) {
          planInitialized = true;
          const saved = planResult?.data;
          if (saved && modules.some(item => item.id === saved.module_id)) {
            const savedModule = modules.find(item => item.id === saved.module_id)!;
            const available = modules.filter(item => item.track === savedModule.track)
              .slice(saved.entry_level * modulesPerLevel,
                saved.entry_level * modulesPerLevel + saved.course_length / daysPerModule);
            const next = available.find(item => completedDays(merged, item) < daysPerModule);
            setPreferences({ moduleId: completedDays(merged, savedModule) === daysPerModule && next
              ? next.id : saved.module_id, duration: saved.duration === 30 ? 30 : 10,
              entry: saved.entry_level, length: saved.course_length });
          }
        }
        setSyncError(false);
      } catch {
        if (active) setSyncError(true);
      } finally {
        if (active && initial) setCloudReady(true);
        busy = false;
      }
    }
    void sync(true);
    const onFocus = () => { void sync(!planInitialized); };
    const onVisible = () => { if (document.visibilityState === 'visible') void sync(!planInitialized); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onVisible); };
  }, [storage, userId]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === storage + ':progress') {
        progressRef.current = mergeProgress(progressRef.current, read<Progress>(event.key, {}));
        setProgress(progressRef.current);
      }
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [storage]);

  function finish(index: number) {
    const latest = mergeProgress(progressRef.current, read<Progress>(storage + ':progress', {}));
    const previous = completedDays(latest, module);
    if (index !== previous) return;
    const updated = { ...latest, [module.id]: index + 1 };
    setProgress(updated);
    progressRef.current = updated;
    write(storage + ':progress', updated);
    if (userId && supabase) {
      void supabase.from('course_day_progress').upsert({ user_id: userId, module_id: module.id,
        completed_days: index + 1 }, { onConflict: 'user_id,module_id' }).then(({ error }) => {
        if (error) setSyncError(true);
        else setSyncError(false);
      });
    }
  }

  function open(index: number | null) {
    if (index !== null && (index < 0 || index > completed || index >= module.days.length)) return;
    stopSpeech();
    setDayIndex(index);
    window.scrollTo(0, 0);
  }

  function selectPlan(nextTrack: 'en' | 'hi', nextEntry: number, nextLength: CourseLength) {
    const available = courseLengths.filter(value => value <= (levels.length - nextEntry) * 30);
    const newLength = available.includes(nextLength) ? nextLength : available.at(-1)!;
    const nextPlan = modules.filter(candidate => candidate.track === nextTrack)
      .slice(nextEntry * modulesPerLevel, nextEntry * modulesPerLevel + newLength / daysPerModule);
    const next = nextPlan.find(candidate => completedDays(progress, candidate) < daysPerModule) ?? nextPlan.at(-1)!;
    open(null);
    setPreferences({ moduleId: next.id, duration, entry: nextEntry, length: newLength });
  }

  function nextDay() {
    if (dayIndex === null) return;
    if (dayIndex + 1 < module.days.length) {
      open(dayIndex + 1);
      return;
    }
    const next = plan[position + 1];
    if (next && position + 1 < accessible) {
      setPreferences({ moduleId: next.id, duration, entry, length });
      setDayIndex(0);
      window.scrollTo(0, 0);
    } else open(null);
  }

  const langName = track === 'en' ? 'English' : 'Hindi';

  if (!cloudReady) return <div className="loading">Syncing course progress…</div>;

  return <main className="pilot-shell">
    <div className="pilot-frame">
      {dayIndex === null
        ? <>
          <a className="text-button pilot-back" href="#learn"><ArrowLeft size={17} /> All Brahmastra lessons</a>
          <header className="pilot-hero">
            <div><h1>Brahmastra day-wise course</h1>
              <p>Rule samjho, practice karo, phir mastery check do.</p></div>
            <span className="pilot-hero-icon" aria-hidden="true"><BookOpen size={34} /></span>
          </header>
          <section className="panel pilot-settings" aria-labelledby="pilot-settings">
            <h2 id="pilot-settings">Apna course plan chuno</h2>
            <div className="pilot-controls">
              <label>Language
                <select value={track} onChange={event => selectPlan(event.target.value === 'hi' ? 'hi' : 'en', entry, length)}>
                  <option value="en">English</option><option value="hi">Hindi</option>
                </select>
              </label>
              <label>Starting level
                <select value={entry} onChange={event => selectPlan(track, Number(event.target.value), length)}>
                  {levels.map((level, index) => <option value={index} key={level}>{level}</option>)}
                </select>
              </label>
              <label>Course length
                <select value={length} onChange={event => selectPlan(track, entry, Number(event.target.value) as CourseLength)}>
                  {availableLengths.map(value => <option value={value} key={value}>{value} study days</option>)}
                </select>
              </label>
              <label>Study time
                <select value={duration} onChange={event => setPreferences({ moduleId: module.id, entry, length, duration: event.target.value === '30' ? 30 : 10 })}>
                  <option value={10}>10 minutes</option><option value={30}>30 minutes</option>
                </select>
              </label>
            </div>
            <p className="pilot-muted">{duration === 10
              ? 'Ek core lesson, 2 guided questions aur mastery check.'
              : 'Core lesson, guided questions, likhkar applied practice aur mastery check.'}</p>
          </section>
          <section className="panel pilot-schedule" aria-labelledby="pilot-days">
            <div className="pilot-section-heading"><h2 id="pilot-days">{langName} · {module.title}</h2>
              <span>{planCompleted}/{length} course days complete</span></div>
            <label className="input-label">Module
              <select value={module.id} onChange={event => setPreferences({ ...preferences, moduleId: event.target.value, entry, length })}>
                {plan.map((candidate, index) => <option value={candidate.id} key={candidate.id} disabled={index >= accessible}>
                  {candidate.title}{candidate.topic ? ' · ' + candidate.topic : ''}{index >= accessible ? ' (Locked)' : ''}
                </option>)}
              </select>
            </label>
            <p>9/10 par agla day khulega. {userId ? 'Progress aapke account se phone aur laptop par sync hoti hai.' : 'Sign in karke progress phone aur laptop par sync karo.'}</p>
            {syncError && <p role="status">Cloud sync abhi nahi ho pa rahi. Progress is browser mein saved hai; online aane par dobara sync hogi.</p>}
            <ol className="pilot-day-list">{module.days.map((day, index) =>
              <li key={day.title}>
                <button className="pilot-day" type="button" disabled={index > completed} onClick={() => open(index)}>
                  <span className="pilot-day-number">Day {position * daysPerModule + index + 1}</span>
                  <strong lang={module.track}>{day.title}</strong>
                  <span>{index < completed ? <><CheckCircle2 size={17} /> Complete</>
                    : index > completed ? <><LockKeyhole size={17} /> Locked</> : <><ArrowRight size={17} /> Start</>}</span>
                </button>
              </li>)}</ol>
          </section>
        </>
        : <>
          <button className="text-button pilot-back" type="button" onClick={() => open(null)}><ArrowLeft size={17} /> All course days</button>
          <Lesson key={module.id + ':' + dayIndex + ':' + duration} day={module.days[dayIndex]} index={dayIndex}
            module={module} duration={duration} audio={Boolean(userId)} alreadyComplete={dayIndex < completed} onPass={() => finish(dayIndex)}
            planDay={position * daysPerModule + dayIndex + 1} hasNextModule={Boolean(plan[position + 1])}
            onNext={nextDay} />
        </>}
    </div>
  </main>;
}

function Lesson({ day, index, module, duration, audio, alreadyComplete, planDay, hasNextModule, onPass, onNext }: {
  day: Day; index: number; module: PilotModule; duration: Duration; audio: boolean; alreadyComplete: boolean; planDay: number; hasNextModule: boolean; onPass: () => void; onNext: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('learn');
  const [guidedIndex, setGuidedIndex] = useState(0);
  const [choice, setChoice] = useState('');
  const [checked, setChecked] = useState(false);
  const [written, setWritten] = useState('');
  const [showModel, setShowModel] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [responses, setResponses] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const guided = day.questions.slice(0, 2);
  const bank = day.questions.slice(guided.length);
  const offset = attempt * masteryLength % bank.length;
  const mastery = [...bank.slice(offset), ...bank.slice(0, offset)].slice(0, masteryLength);
  const score = responses.filter((response, position) => answerMatches(response, mastery[position].answer)).length;
  const passed = score >= requiredScore;
  const intervals = duration === 10 ? [3, 3, 4] : [7, 13, 10];

  function go(next: Phase) {
    stopSpeech();
    setPhase(next);
    setChoice('');
    setChecked(false);
  }

  useEffect(() => {
    heading.current?.focus();
  }, [phase, guidedIndex, responses.length]);

  function submitAnswer() {
    const question = mastery[responses.length];
    if (!question || !choice.trim()) return;
    const next = [...responses, choice];
    setResponses(next);
    setChoice('');
    if (next.length === masteryLength) {
      const correct = next.filter((response, position) => answerMatches(response, mastery[position].answer)).length;
      if (correct >= requiredScore) onPass();
      go('result');
    }
  }

  const steps = ['Learn', 'Practice', 'Mastery check'];
  const stage = phase === 'learn' ? 0 : phase === 'practice' ? 1 : 2;
  const question = phase === 'practice' ? guided[guidedIndex] : mastery[responses.length];
  const typed = phase === 'mastery' && question?.prompt.includes('___');

  return <>
    <header className="pilot-hero pilot-lesson-hero">
      <div><p>{module.track === 'en' ? 'English' : 'Hindi'} · {module.title} · Day {planDay}</p>
        <h1 lang={module.track}>{day.title}</h1></div>
      <span className="pilot-duration"><Clock3 size={18} /> {duration} min</span>
    </header>
    <ol className="pilot-stages" aria-label="Lesson stages">
      {steps.map((step, position) => <li key={step} aria-current={position === stage ? 'step' : undefined}>
        <strong>{step}</strong><span>~{intervals[position]} min</span></li>)}
    </ol>

    {phase === 'learn' && <section className="panel pilot-step">
      <h2 tabIndex={-1} ref={heading}>Pehle rule samjho</h2>
      <div className="pilot-rule"><h3>Grammar rule</h3>{day.rule.split('\n').map(rule => <p key={rule}>{rule}</p>)}</div>
      <div className="pilot-exception"><h3>Special case</h3>{day.specialCase.split('\n').map(rule => <p key={rule}>{rule}</p>)}</div>
      <div className="pilot-examples"><h3>Worked examples</h3>
        {day.examples.map(example => <p key={example}>{example}</p>)}
        {audio && <SpeakButton text={day.examples.map(example => example.split(' — ')[0]).join(' ')}
          lang={module.track} label="Listen to examples" />}
      </div>
      <button className="button primary" type="button" onClick={() => go('practice')}>Start practice <ArrowRight size={18} /></button>
    </section>}

    {phase === 'practice' && <section className="panel pilot-step">
      <h2 tabIndex={-1} ref={heading}>Guided practice</h2>
      {question ? <>
        <p className="pilot-muted">Practice {guidedIndex + 1} of {guided.length}</p>
        <QuestionField question={question} choice={choice} onChange={value => { setChoice(value); setChecked(false); }} />
        {checked && <div className="pilot-feedback" role="status">
          <strong>{answerMatches(choice, question.answer) ? 'Sahi jawab.' : 'Ek baar phir try karo.'}</strong>
          {!answerMatches(choice, question.answer) && <p>{choice} ki jagah <strong>{question.answer}</strong> use karo.</p>}
          <p>{day.rule}</p>
        </div>}
        {checked && answerMatches(choice, question.answer) ? <button type="button" className="button primary"
          onClick={() => {
            if (guidedIndex + 1 === guided.length && duration === 10) go('mastery');
            else { setGuidedIndex(guidedIndex + 1); setChoice(''); setChecked(false); }
          }}>{guidedIndex + 1 === guided.length ? duration === 10 ? 'Start mastery check' : 'Continue to applied practice' : 'Next practice'}</button>
          : <button className="button primary" type="button" disabled={!choice.trim()} onClick={() => setChecked(true)}>Check practice answer</button>}
      </> : <>
        <h3>Applied practice</h3><p>{day.practice}</p>
        <label className="input-label">Apna jawab likho
          <textarea rows={5} value={written} maxLength={2000} onChange={event => setWritten(event.target.value)} />
        </label>
        {showModel ? <>
          <div className="pilot-feedback"><strong>Sample answer</strong><p lang={module.track}>{day.model}</p></div>
          <p className="pilot-muted">Apne jawab mein rule aur special case check karo, phir scored practice shuru karo.</p>
          <button className="button primary" type="button" onClick={() => go('mastery')}>Start mastery check</button>
        </> : <button className="button outline" type="button" disabled={!written.trim()} onClick={() => setShowModel(true)}>Compare with sample answer</button>}
      </>}
    </section>}

    {phase === 'mastery' && question && <section className="panel pilot-step">
      <h2 tabIndex={-1} ref={heading}>Mastery check</h2>
      <p className="pilot-muted">Question {responses.length + 1} of {masteryLength} · Pass ke liye {requiredScore}/{masteryLength}</p>
      <QuestionField question={question} choice={choice} onChange={setChoice} typed={typed} />
      <button type="button" className="button primary" disabled={!choice.trim()} onClick={submitAnswer}>
        {responses.length + 1 === masteryLength ? 'Submit mastery check' : 'Next question'}
      </button>
    </section>}

    {phase === 'result' && <section className="panel pilot-step">
      <h2 tabIndex={-1} ref={heading}>{passed ? 'Mastery passed' : 'Phir se practice karo'}</h2>
      <p className="pilot-score">{score}/{masteryLength} <span>({score * 10}%)</span></p>
      <p>{passed ? 'Day complete.' : alreadyComplete ? 'Is day ka pehle wala pass score saved hai.' : 'Agla day locked hai. 9/10 chahiye.'}</p>
      {!passed && <div className="pilot-rule"><h3>Rule dobara dekho</h3><p>{day.rule}</p><p>{day.specialCase}</p></div>}
      {score < masteryLength && <details className="pilot-review">
        <summary>Missed answers dekho</summary>
        <ul>{mastery.map((item, position) => answerMatches(responses[position], item.answer) ? null :
          <li key={item.prompt}><strong>{item.prompt}</strong><br />Sahi jawab: {item.answer}{item.feedback && <><br />{item.feedback}</>}</li>)}</ul>
      </details>}
      {passed
        ? <button className="button primary" type="button" onClick={onNext}>{index + 1 < module.days.length ? 'Next day' : hasNextModule ? 'Next module' : 'Finish course'} <ArrowRight size={18} /></button>
        : <button className="button primary" type="button" onClick={() => { setAttempt(attempt + 1); setResponses([]); go('mastery'); }}>Retry mastery check</button>}
    </section>}
  </>;
}

function QuestionField({ question, choice, onChange, typed }: {
  question: Question; choice: string; onChange: (value: string) => void; typed?: boolean;
}) {
  const options = [...question.distractors];
  const slot = [...question.prompt].reduce((sum, character) => sum + (character.codePointAt(0) ?? 0), 0) % (options.length + 1);
  options.splice(slot, 0, question.answer);
  return <fieldset className="pilot-question" key={question.prompt}>
    <legend>{question.prompt}</legend>
    {typed
      ? <label className="input-label">Missing word likho
        <span className="pilot-muted">Word bank: {options.join(' · ')}</span>
        <input aria-label="Missing word likho" autoComplete="off" value={choice} onChange={event => onChange(event.target.value)} maxLength={80} />
      </label>
      : options.map(option => <label className="pilot-option" key={option}>
        <input type="radio" name="pilot-answer" checked={choice === option} onChange={() => onChange(option)} />
        <span>{option}</span>
      </label>)}
  </fieldset>;
}
