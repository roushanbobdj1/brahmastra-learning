import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Bell, BookOpen, Check, Crown, Flame, Medal, Palette, ShieldCheck, Sparkles, Star, Trophy } from 'lucide-react';
import { defaultPlan, saveJourney } from './journey';
import type { LearningPlan, Reminder } from './types';
import { levels } from './types';
import { message } from './ui';
import { studyRpc } from './study';
import { Placement } from './Placement';
import { CourseHome, DashboardStickers, DashboardThemePreview } from './StudyDashboard';
import type { StudyCourse } from './study';
import type { Lesson, Progress } from './types';

const themes = [
  { value: 'violet', label: 'Violet' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'sunset', label: 'Sunset' },
  { value: 'forest', label: 'Forest' },
] as const;

export function Setup({ userId, email, initial, timezone, reminder, save, back, course, lessons = [], progress = [] }: {
  userId: string; email?: string; initial: LearningPlan | null; timezone: string; reminder: Reminder;
  save: (plan: LearningPlan) => Promise<void>; back?: () => void;
  course?: StudyCourse | null; lessons?: Lesson[]; progress?: Progress[];
}) {
  const [plan, setPlan] = useState<LearningPlan>(initial ?? defaultPlan(email?.split('@')[0]));
  const [time, setTime] = useState(reminder.local_time.slice(0, 5));
  const [notifications, setNotifications] = useState(initial ? reminder.enabled : true);
  const [levelCheck, setLevelCheck] = useState(false);
  const [fullPreview, setFullPreview] = useState(false);
  const previewDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = previewDialog.current;
    if (fullPreview) dialog?.showModal();
    else if (dialog?.open) dialog.close();
  }, [fullPreview]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function changePlan(changes: Partial<LearningPlan>) {
    setPlan(current => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await saveJourney(userId, plan, { ...reminder, enabled: notifications, local_time: time || reminder.local_time.slice(0, 5), timezone }, timezone);
      await save(plan);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  if (levelCheck) return <div className="journey-page">
    <button className="text-button setup-back" onClick={() => setLevelCheck(false)}>
      <ArrowLeft size={17} /> {initial ? 'Back to course preferences' : 'Back to course setup'}
    </button>
    <Placement initialTrack={plan.language === 'hi' ? 'hi' : 'en'} initialLevel={plan.start_level} signedIn
      onSignIn={() => undefined}
      onSave={async (track, level) => {
        changePlan({
          language: plan.language === 'both' ? 'both' : track,
          start_level: level,
          target_level: levels[Math.max(levels.indexOf(level), levels.indexOf(plan.target_level))],
        });
        setLevelCheck(false);
      }} />
  </div>;

  return <div className="journey-page setup-page">
    {back && <button className="text-button setup-back" onClick={back} disabled={busy}><ArrowLeft size={17} /> Back to profile</button>}
    <header className="setup-hero">
      <div>
        <h1>{initial ? 'Course preferences' : 'Set up your course'}</h1>
        <p>{initial ? 'Changes to your study plan apply to future study days.' : 'Choose what to study and set a daily goal.'}</p>
      </div>
      <span className="dashboard-sticker setup-hero-sticker" aria-hidden="true"><BookOpen size={34} /></span>
    </header>

    <form className="setup-form" onSubmit={submit} aria-busy={busy}>
      <fieldset className="panel setup-section setup-course" disabled={busy}>
        <legend><BookOpen size={18} aria-hidden="true" /> Study plan</legend>
        <div className="journey-fields">
          <label>Your display name<input required minLength={2} maxLength={32} value={plan.display_name}
            onChange={e => changePlan({ display_name: e.target.value })} /></label>
          <label>Languages<select value={plan.language} onChange={e => changePlan({ language: e.target.value as LearningPlan['language'] })}>
            <option value="en">English</option><option value="hi">हिन्दी</option><option value="both">English + हिन्दी</option>
          </select></label>
          <label>Starting level<select value={plan.start_level} onChange={e => {
            const start = e.target.value as LearningPlan['start_level'];
            changePlan({ start_level: start, target_level: levels[Math.max(levels.indexOf(start), levels.indexOf(plan.target_level))] });
          }}>{levels.map(level => <option key={level}>{level}</option>)}</select></label>
          <label>Target level<select value={plan.target_level} onChange={e => changePlan({ target_level: e.target.value as LearningPlan['target_level'] })}>
            {levels.slice(levels.indexOf(plan.start_level)).map(level => <option key={level}>{level}</option>)}
          </select></label>
          <label>Target in days<input type="number" required min="14" max="365" value={plan.target_days || ''}
            onChange={e => changePlan({ target_days: Number(e.target.value) })} /></label>
          <label>Study each day<select value={plan.minutes} onChange={e => changePlan({ minutes: Number(e.target.value) })}>
            {[10, 15, 20, 30, 45, 60].map(minutes => <option value={minutes} key={minutes}>{minutes} minutes</option>)}
          </select><small>Required lessons fit this time on future study days. Listening and speaking are extra practice.</small></label>
          <label>Knowledge topics<select value={plan.knowledge} onChange={e => changePlan({ knowledge: e.target.value as LearningPlan['knowledge'] })}>
            <option value="gk">General knowledge</option><option value="current">Current affairs</option><option value="both">Both</option>
          </select></label>
        </div>
        <button className="text-button setup-placement" type="button" onClick={() => setLevelCheck(true)}>
          Take the placement check <ArrowRight size={16} />
        </button>
      </fieldset>

      <fieldset className="panel setup-section" disabled={busy}>
        <legend><Palette size={18} aria-hidden="true" /> Color theme</legend>
        <div className="setup-themes">
          {themes.map(({ value, label }) => <label className="setup-theme" data-swatch={value} key={value}>
            <input type="radio" name="theme" value={value} checked={(plan.theme ?? 'violet') === value}
              onChange={() => changePlan({ theme: value })} />
            <span className="setup-swatch" aria-hidden="true" /><span>{label}</span>
          </label>)}
        </div>
        <DashboardThemePreview plan={plan} open={() => setFullPreview(true)} />
      </fieldset>

      <fieldset className="panel setup-section" disabled={busy}>
        <legend><Bell size={18} aria-hidden="true" /> Study reminders</legend>
        <label className="setup-toggle">
          <span>Enable study reminders</span>
          <input type="checkbox" checked={notifications} onChange={e => setNotifications(e.target.checked)} />
        </label>
        <div className="journey-fields">
          <label>Reminder time<input type="time" required={notifications} disabled={!notifications} value={time}
            onChange={e => setTime(e.target.value)} /></label>
        </div>
      </fieldset>

      <fieldset className="panel setup-section" disabled={busy}>
        <legend><ShieldCheck size={18} aria-hidden="true" /> Privacy</legend>
        <label className="setup-toggle">
          <span>Join the study leaderboard
            <small>Share your display name and study activity on the leaderboard.</small>
          </span>
          <input type="checkbox" checked={plan.leaderboard} onChange={e => changePlan({ leaderboard: e.target.checked })} />
        </label>
      </fieldset>

      <div className="setup-submit">
        {error && <p role="alert" className="inline-error">{error}</p>}
        <button className="button primary" disabled={busy}>
          <Check size={18} /> {busy ? 'Saving…' : initial ? 'Save course preferences' : 'Create my course'}
        </button>
      </div>
    </form>
    <dialog ref={previewDialog} className="full-dashboard-preview shell" data-theme={plan.theme ?? 'violet'}
      aria-label="Full dashboard preview" onClose={() => setFullPreview(false)}>
      <div className="full-preview-toolbar">
        <button className="button outline" type="button" onClick={() => setFullPreview(false)}>
          <ArrowLeft size={18} /> Back to course preferences
        </button>
      </div>
      <div className="container dashboard-canvas" inert>
        <DashboardStickers />
        <CourseHome plan={plan} course={course ?? { today: new Date().toISOString().slice(0, 10), days: [], activity: {}, attempts: [] }}
          lessons={lessons} progress={progress} open={() => undefined} go={() => undefined} />
      </div>
    </dialog>
  </div>;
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
  const top = data?.entries.slice(0, 3) ?? [];
  const rest = data?.entries.slice(3) ?? [];
  const score = (entry: RankEntry) => category === 'streak' ? entry.streak + ' days' : hours(entry[category]);
  return <div className="journey-page leaderboard-page">
    <header className="leaderboard-hero">
      <div><span className="eyebrow"><Sparkles size={16} /> Learn together</span><h1>Study leaderboard</h1>
        <p>See how the community studies each week.</p></div>
      <div className="leaderboard-hero-art" aria-hidden="true"><Star className="leaderboard-star" size={28} fill="currentColor" />
        <span className="leaderboard-trophy"><Trophy size={70} /><span className="leaderboard-smile" /></span><Sparkles size={30} /></div>
    </header>
    <div className="segments" role="group" aria-label="Leaderboard category">
      <button aria-pressed={category === 'weekly'} onClick={() => setCategory('weekly')}>This week</button>
      <button aria-pressed={category === 'overall'} onClick={() => setCategory('overall')}>All time</button>
      <button aria-pressed={category === 'streak'} onClick={() => setCategory('streak')}>Streaks</button>
    </div>
    {opted ? <div className="leaderboard-my-rank"><Medal size={23} /><span>Your rank</span><strong>{data?.my_rank ? '#' + data.my_rank : 'Unranked'}</strong></div>
      : <button className="button outline leaderboard-join" onClick={settings}>Join from Profile</button>}
    {error && <p className="inline-error" role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading ranks…</p>}
    {data && (data.entries.length ? <>
      <section className="leaderboard-podium" aria-label="Top learners">
        {top.map((entry, index) => <article className={`leaderboard-winner rank-${entry.position}`} key={`${entry.position}-${index}`}>
          <span className="winner-place">{entry.position === 1 ? <Crown size={23} /> : entry.position === 2 ? <Star size={22} /> : <Flame size={22} />} #{entry.position}</span>
          <span className="winner-avatar" aria-hidden="true">{entry.name.trim().charAt(0).toLocaleUpperCase() || '★'}</span>
          <strong>{entry.name}{entry.mine && <small> · You</small>}</strong><b>{score(entry)}</b>
          <small>{hours(entry.weekly)} this week · {hours(entry.overall)} overall</small>
        </article>)}
      </section>
      {rest.length > 0 && <section className="leaderboard-trail" aria-label="More learners">
        {rest.map((entry, index) => <div className={entry.mine ? 'mine' : ''} key={`${entry.position}-${index}`}>
          <span className="trail-place">#{entry.position}</span><span className="trail-avatar" aria-hidden="true">{entry.name.trim().charAt(0).toLocaleUpperCase() || '★'}</span>
          <span className="trail-name"><strong>{entry.name}{entry.mine && ' · You'}</strong><small>{hours(entry.weekly)} this week · {hours(entry.overall)} overall</small></span>
          <b>{score(entry)}</b>
        </div>)}
      </section>}
    </> : <div className="leaderboard-empty"><Trophy size={44} /><p>No learners have qualified for this board yet.</p></div>)}
  </div>;
}
