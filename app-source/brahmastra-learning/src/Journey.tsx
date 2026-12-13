import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { defaultPlan, saveJourney } from './journey';
import type { LearningPlan, Reminder } from './types';
import { levels } from './types';
import { message } from './ui';
import { studyRpc } from './study';
import { Placement } from './Placement';

export function Setup({ userId, email, initial, timezone, reminder, save }: {
  userId:string; email?:string; initial:LearningPlan|null; timezone:string; reminder:Reminder; save:(plan:LearningPlan)=>Promise<void>;
}) {
  const [plan,setPlan]=useState<LearningPlan>(initial??defaultPlan(email?.split('@')[0]));
  const [time,setTime]=useState(reminder.local_time.slice(0,5));
  const [notifications,setNotifications]=useState(initial ? reminder.enabled : true);
  const [levelCheck,setLevelCheck]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(event:FormEvent) {
    event.preventDefault(); setBusy(true);setError('');
    try { await saveJourney(userId,plan,{...reminder,enabled:notifications,local_time:time,timezone},timezone); await save(plan); }
    catch(e){setError(message(e));}finally{setBusy(false);}
  }
  if (levelCheck) return <div><button className="text-button" onClick={() => setLevelCheck(false)}>Back to course setup</button>
    <Placement initialTrack={plan.language==='hi'?'hi':'en'} initialLevel={plan.start_level} signedIn onSignIn={() => undefined}
      onSave={async (track,level) => {
        setPlan({...plan,language:plan.language==='both'?'both':track,start_level:level,
          target_level:levels[Math.max(levels.indexOf(level),levels.indexOf(plan.target_level))]});
        setLevelCheck(false);
      }}/></div>;
  return <div className="journey-page"><div className="journey-intro"><span className="eyebrow"><Sparkles size={16}/> Personal learning journey</span>
    <h1>Build a course around your goals.</h1><p>Set a realistic target. If you miss a day, your unfinished lessons are ready when you return.</p></div>
    <form className="panel journey-form" onSubmit={submit}>
      <div className="journey-fields"><label>Your display name<input required minLength={2} maxLength={32} value={plan.display_name} onChange={e=>setPlan({...plan,display_name:e.target.value})}/></label>
      <label>Languages<select value={plan.language} onChange={e=>setPlan({...plan,language:e.target.value as LearningPlan['language']})}><option value="en">English</option><option value="hi">हिन्दी</option><option value="both">English + हिन्दी</option></select></label>
      <label>Knowledge topics<select value={plan.knowledge} onChange={e=>setPlan({...plan,knowledge:e.target.value as LearningPlan['knowledge']})}><option value="gk">General knowledge</option><option value="current">Current affairs</option><option value="both">Both</option></select></label>
      <label>Where are you now?<select value={plan.start_level} onChange={e=>{const next=e.target.value as LearningPlan['start_level'];setPlan({...plan,start_level:next,target_level:levels.indexOf(plan.target_level)<levels.indexOf(next)?next:plan.target_level});}}>{levels.map(l=><option key={l}>{l}</option>)}</select></label>
      <label>Level to reach<select value={plan.target_level} onChange={e=>setPlan({...plan,target_level:e.target.value as LearningPlan['target_level']})}>{levels.filter(l=>levels.indexOf(l)>=levels.indexOf(plan.start_level)).map(l=><option key={l}>{l}</option>)}</select></label>
      <label>Target in days<input type="number" min="14" max="365" value={plan.target_days} onChange={e=>setPlan({...plan,target_days:Number(e.target.value)})}/></label>
      <label>Study each day<select value={plan.minutes} onChange={e=>setPlan({...plan,minutes:Number(e.target.value)})}>{[10,15,20,30,45,60].map(n=><option value={n} key={n}>{n} minutes</option>)}</select></label>
      <label>Daily reminder<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label>
      <label>Color theme<select value={plan.theme??'violet'} onChange={e=>setPlan({...plan,theme:e.target.value as LearningPlan['theme']})}><option value="violet">Violet</option><option value="ocean">Ocean</option><option value="sunset">Sunset</option><option value="forest">Forest</option></select></label></div>
      <button className="text-button" type="button" onClick={() => setLevelCheck(true)}>Take the placement check</button>
      <label className="toggle-line"><span>Enable study reminders</span><input type="checkbox" checked={notifications} onChange={e=>setNotifications(e.target.checked)}/></label>
      <label className="toggle-line"><span>Share my display name and study activity on the leaderboard</span><input type="checkbox" checked={plan.leaderboard} onChange={e=>setPlan({...plan,leaderboard:e.target.checked})}/></label>
      <p className="journey-hint">Changes to preferences apply to future study days. Your current study day and past results are saved.</p>
      {error&&<p role="alert" className="inline-error">{error}</p>}
      <button className="button primary" disabled={busy}>{busy?'Saving your course…':initial?'Save course preferences':'Create my course'} <ArrowRight size={18}/></button>
    </form></div>;
}

type RankEntry = { position: number; name: string; overall: number; weekly: number; streak: number; mine: boolean };
export function Leaderboard({ opted, settings }: { opted: boolean; settings: () => void }) {
  const [category, setCategory] = useState<'weekly' | 'overall' | 'streak'>('weekly');
  const [data, setData] = useState<{ entries: RankEntry[]; my_rank: number | null } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setData(null); setError('');
    studyRpc<NonNullable<typeof data>>('study_leaderboard', { category })
      .then(value => { if (live) setData(value); })
      .catch(failure => { if (live) setError(message(failure)); });
    return () => { live = false; };
  }, [category]);
  const hours = (seconds: number) => (seconds / 3600).toFixed(2) + ' h';
  return <div className="journey-page"><div className="intro"><h1>Study leaderboard</h1><p>See how the community studies each week.</p></div>
    <div className="segments" role="group" aria-label="Leaderboard category">
      <button aria-pressed={category === 'weekly'} onClick={() => setCategory('weekly')}>This week</button>
      <button aria-pressed={category === 'overall'} onClick={() => setCategory('overall')}>All time</button>
      <button aria-pressed={category === 'streak'} onClick={() => setCategory('streak')}>Streaks</button>
    </div>
    {opted ? <p>Your rank · {data?.my_rank ? '#' + data.my_rank : 'Unranked'}</p> : <button className="text-button" onClick={settings}>Join from Profile</button>}
    {error && <p className="inline-error" role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading ranks…</p>}
    {data && <div className="panel leaderboard-list">{data.entries.length ? data.entries.map((entry,index) => <div key={index} className={entry.mine ? 'mine' : ''}>
      <strong>#{entry.position}</strong><span>{entry.name}{entry.mine && ' · You'}<small>{hours(entry.weekly)} this week · {hours(entry.overall)} overall</small></span>
      <b>{category === 'streak' ? entry.streak + ' days' : hours(entry[category])}</b>
    </div>) : <p>No learners have qualified for this board yet.</p>}</div>}
  </div>;
}
