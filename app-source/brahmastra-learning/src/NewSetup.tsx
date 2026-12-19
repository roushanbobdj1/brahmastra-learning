import { UiText, UiLanguageProvider, translateUi } from './learnerLanguage';
import { useState, type FormEvent } from 'react';
import { defaultPlan, saveJourney } from './journey';
import { levels, type LearningPlan, type Reminder } from './types';
import { message } from './ui';

export function NewSetup({ userId, email, initial, timezone, reminder, saved, back, newLevelPath = false }: {
  userId: string; email?: string; initial: LearningPlan | null; timezone: string;
  reminder: Reminder; saved: (plan: LearningPlan) => Promise<void>; back?: () => void; newLevelPath?: boolean;
}) {
  const [plan, setPlan] = useState<LearningPlan>(initial ?? defaultPlan(email?.split('@')[0]));
  const [schedule, setSchedule] = useState(reminder);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const change = (value: Partial<LearningPlan>) => setPlan(current => ({ ...current, ...value }));
  async function submit(event: FormEvent) {
    event.preventDefault(); setWorking(true); setError('');
    try {
      const start_level = initial?.start_level ?? (newLevelPath ? 'Beginner' : plan.start_level);
      const next = { ...plan, start_level,
        target_level: levels[Math.max(levels.indexOf(start_level),levels.indexOf(plan.target_level))] };
      await saveJourney(userId, next, schedule, timezone);
      await saved(next);
    } catch (failure) { setError(message(failure)); }
    finally { setWorking(false); }
  }
  const t=(text:string)=>translateUi(plan.language,text);
  return <UiLanguageProvider language={plan.language}><div className="journey-page setup-page" lang={plan.language==='hi'?'hi':'en'}>
    <header className="setup-hero"><div><h1>{<UiText text={initial ? 'Learning preferences' : 'Set up your learning'}/>}</h1>
      <p>{newLevelPath ? (plan.language === 'hi' ? 'स्तर 1 से शुरुआत करें। अगला स्तर खोलने के लिए 80% अंक पाएं।' : 'Start at Level 1. Score 80% to unlock the next level.') : <UiText text="Choose your current level and adaptive daily learning pace."/>}</p></div></header>
    <form className="setup-form" onSubmit={submit}>
      <fieldset className="panel setup-section" disabled={working}><legend><UiText text={"Learning plan"}/></legend><div className="journey-fields">
        <label><UiText text={"Name"}/><input required minLength={2} maxLength={32} value={plan.display_name} onChange={event => change({ display_name: event.target.value })}/></label>
        <label><UiText text={"Language"}/><select value={plan.language} onChange={event => change({ language: event.target.value as LearningPlan['language'] })}>
          <option value="en"><UiText text={"English"}/></option><option value="hi">हिन्दी</option><option value="both"><UiText text={"Both"}/></option></select></label>
        {!newLevelPath&&!initial && <label><UiText text={"Current level"}/><select value={plan.start_level} onChange={event => change({ start_level: event.target.value as LearningPlan['start_level'] })}>
          {levels.map(level => <option key={level} value={level}>{t(level)}</option>)}</select></label>}
        {!newLevelPath && <label><UiText text={"Study each day"}/><select value={plan.minutes} onChange={event => change({ minutes: Number(event.target.value) })}>
          {[10,15,20,30,45,60].map(minutes => <option key={minutes} value={minutes}>{minutes} {plan.language==='hi'?'मिनट/दिन':'min/day'}{!newLevelPath&&(' · '+(minutes%10===5?Math.floor(minutes/10)+'–'+Math.ceil(minutes/10):minutes/10)+' '+(plan.language==='hi'?'चरण':'steps'))}</option>)}</select></label>}
        <div className="journey-fields" style={{gridColumn:'1 / -1'}}><div><strong><UiText text={newLevelPath?"500 level learning path":"Adaptive learning path"}/></strong><p><UiText text={newLevelPath?"Levels 1–200 have 10 questions, 201–400 have 15, and 401 onwards have 20. Pass with 80%; Both requires 80% in each language. Retry with fresh questions and continue as many ready levels as you pass.":"10 questions per step. Pass with 80%. Each level ends with a mastery check requiring 80% in every selected language."}/></p>{!newLevelPath&&<p>{t('From Beginner to Master: approximately')} {Math.ceil(1500/plan.minutes)} {t('successful study days at this pace, if every step is passed. For 15 or 45 minutes, alternate the lower and higher step goal on successful study days. Time is a planning estimate, not a timer. A daily goal is locked once practice starts; changes apply on your next study day.')}</p>}</div></div>
        <label><UiText text={"GK topics"}/><select value={plan.knowledge} onChange={event => change({ knowledge: event.target.value as LearningPlan['knowledge'] })}>
          <option value="gk"><UiText text={"General knowledge"}/></option><option value="current"><UiText text={"Current affairs"}/></option><option value="both"><UiText text={"Both"}/></option></select></label>
      </div></fieldset>
      <fieldset className="panel setup-section" disabled={working}><legend><UiText text={"Preferences"}/></legend><div className="journey-fields">
        <label><UiText text={"Theme"}/><select value={plan.theme ?? 'violet'} onChange={event => change({ theme: event.target.value as LearningPlan['theme'] })}>
          <option value="violet"><UiText text={"Violet"}/></option><option value="ocean"><UiText text={"Ocean"}/></option><option value="sunset"><UiText text={"Sunset"}/></option><option value="forest"><UiText text={"Forest"}/></option></select></label>
        <label className="setup-toggle"><span><UiText text={"Enable reminders"}/></span><input type="checkbox" checked={schedule.enabled} onChange={event => setSchedule(value => ({ ...value, enabled: event.target.checked }))}/></label>
        {schedule.enabled && <label><UiText text="Reminder time"/><input type="time" value={schedule.local_time.slice(0,5)} onChange={event => setSchedule(value => ({ ...value, local_time: event.target.value }))}/></label>}
        <label className="setup-toggle"><span><UiText text={"Join leaderboard"}/></span><input type="checkbox" checked={plan.leaderboard} onChange={event => change({ leaderboard: event.target.checked })}/></label>
      </div></fieldset>
      {error && <p role="alert" className="inline-error">{error}</p>}
      <div className="device-actions"><button className="button primary" disabled={working}>{<UiText text={working ? 'Saving…' : initial ? 'Save preferences' : 'Continue'}/>}</button>
        {back && <button className="button outline" type="button" onClick={back}><UiText text={"Back"}/></button>}</div>
    </form>
  </div></UiLanguageProvider>;
}
