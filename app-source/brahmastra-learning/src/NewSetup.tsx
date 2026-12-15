import { useState, type FormEvent } from 'react';
import { defaultPlan, saveJourney } from './journey';
import { levels, type LearningPlan, type Reminder } from './types';
import { message } from './ui';

export function NewSetup({ userId, email, initial, timezone, reminder, saved, back }: {
  userId: string; email?: string; initial: LearningPlan | null; timezone: string;
  reminder: Reminder; saved: (plan: LearningPlan) => Promise<void>; back?: () => void;
}) {
  const [plan, setPlan] = useState<LearningPlan>(initial ?? defaultPlan(email?.split('@')[0]));
  const [schedule, setSchedule] = useState(reminder);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const change = (value: Partial<LearningPlan>) => setPlan(current => ({ ...current, ...value }));
  async function submit(event: FormEvent) {
    event.preventDefault(); setWorking(true); setError('');
    try {
      const start_level = initial?.start_level ?? plan.start_level;
      const next = { ...plan, start_level,
        target_level: levels[Math.max(levels.indexOf(start_level),levels.indexOf(plan.target_level))] };
      await saveJourney(userId, next, schedule, timezone);
      await saved(next);
    } catch (failure) { setError(message(failure)); }
    finally { setWorking(false); }
  }
  return <div className="journey-page setup-page">
    <header className="setup-hero"><div><h1>{initial ? 'Learning preferences' : 'Set up your learning'}</h1>
      <p>Choose your current level and adaptive daily learning pace.</p></div></header>
    <form className="setup-form" onSubmit={submit}>
      <fieldset className="panel setup-section" disabled={working}><legend>Learning plan</legend><div className="journey-fields">
        <label>Name<input required minLength={2} maxLength={32} value={plan.display_name} onChange={event => change({ display_name: event.target.value })}/></label>
        <label>Language<select value={plan.language} onChange={event => change({ language: event.target.value as LearningPlan['language'] })}>
          <option value="en">English</option><option value="hi">हिन्दी</option><option value="both">Both</option></select></label>
        {!initial && <label>Current level<select value={plan.start_level} onChange={event => change({ start_level: event.target.value as LearningPlan['start_level'] })}>
          {levels.map(level => <option key={level}>{level}</option>)}</select></label>}
        <label>Study each day<select value={plan.minutes} onChange={event => change({ minutes: Number(event.target.value) })}>
          {[10,15,20,30,45,60].map(minutes => <option key={minutes} value={minutes}>{minutes} min/day · {minutes%10===5?`${Math.floor(minutes/10)}–${Math.ceil(minutes/10)}`:minutes/10} steps</option>)}</select></label>
        <div className="journey-fields" style={{gridColumn:'1 / -1'}}><div><strong>Adaptive learning path</strong><p>10 questions per step. Pass with 80%. Each level ends with a mastery check requiring 80% in every selected language.</p><p>From Beginner to Master: approximately {Math.ceil(1500/plan.minutes)} successful study days at this pace, if every step is passed. For 15 or 45 minutes, alternate the lower and higher step goal on successful study days. Time is a planning estimate, not a timer. A daily goal is locked once practice starts; changes apply on your next study day.</p></div></div>
        <label>GK topics<select value={plan.knowledge} onChange={event => change({ knowledge: event.target.value as LearningPlan['knowledge'] })}>
          <option value="gk">General knowledge</option><option value="current">Current affairs</option><option value="both">Both</option></select></label>
      </div></fieldset>
      <fieldset className="panel setup-section" disabled={working}><legend>Preferences</legend><div className="journey-fields">
        <label>Theme<select value={plan.theme ?? 'violet'} onChange={event => change({ theme: event.target.value as LearningPlan['theme'] })}>
          <option value="violet">Violet</option><option value="ocean">Ocean</option><option value="sunset">Sunset</option><option value="forest">Forest</option></select></label>
        <label>Reminder time<input type="time" value={schedule.local_time.slice(0,5)} onChange={event => setSchedule(value => ({ ...value, local_time: event.target.value }))}/></label>
        <label className="setup-toggle"><span>Enable reminders</span><input type="checkbox" checked={schedule.enabled} onChange={event => setSchedule(value => ({ ...value, enabled: event.target.checked }))}/></label>
        <label className="setup-toggle"><span>Join leaderboard</span><input type="checkbox" checked={plan.leaderboard} onChange={event => change({ leaderboard: event.target.checked })}/></label>
      </div></fieldset>
      {error && <p role="alert" className="inline-error">{error}</p>}
      <div className="device-actions"><button className="button primary" disabled={working}>{working ? 'Saving…' : initial ? 'Save preferences' : 'Continue'}</button>
        {back && <button className="button outline" type="button" onClick={back}>Back</button>}</div>
    </form>
  </div>;
}
