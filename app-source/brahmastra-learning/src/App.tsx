import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowRight, House, ListChecks, Lightbulb, Target, Settings2, Sparkles, Zap, Trophy, Gamepad2, Menu, X } from 'lucide-react';
import { supabase, initialProfile, initialReminder, dayIn, weekStart, disableDevicePush } from './api';
import { loadJourney, words as starterWords, type Word } from './journey';
import { Practice, type PracticeOverview } from './Practice';
import { NewSetup } from './NewSetup';
import { QuizView } from './QuizView';
import { DailyKnowledge, DailyWords } from './DailyContent';
import { Games } from './Games';
import { Settings } from './Settings';
import { Leaderboard } from './Leaderboard';
import { checkAdmin } from './adminApi';
import { studyRpc } from './study';
import { message } from './ui';
import type { LearningPlan, Profile, Reminder, QuizMode, WordReview, Level } from './types';

type PracticeHistory = { day: string; step: number; score: number | null; total: number; passed: boolean | null; attempt: number };

const ContentStudio = lazy(() => import('./ContentStudio').then(module => ({ default: module.ContentStudio })));
const navigation = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'practice', label: 'Practice', icon: Target },
  { id: 'quiz', label: 'Daily Quiz', icon: ListChecks },
  { id: 'knowledge', label: 'GK & Skills', icon: Lightbulb },
  { id: 'words', label: 'Daily Words', icon: Sparkles },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'progress', label: 'Progress', icon: Target },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'settings', label: 'Profile', icon: Settings2 },
] as const;
type Section = typeof navigation[number]['id'] | 'setup';
function route(): Section {
  const key = location.hash.slice(1);
  return key === 'setup' || navigation.some(item => item.id === key) ? key as Section : 'home';
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  useEffect(() => {
    if (!supabase) return;
    const subscription = supabase.auth.onAuthStateChange((_event, current) => { setSession(current); setReady(true); }).data.subscription;
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    return () => subscription.unsubscribe();
  }, []);
  if (!ready) return <div className="loading">Opening Brahmastra…</div>;
  if (!session) return <div className="login-gate"><div className="login-art"><span className="brand-logo"><Zap size={26}/></span>
    <h1>Brahmastra</h1><p>Build English and Hindi skills with daily questions and 150 progression steps.</p>
    <span>Learn · Practise · Progress</span></div><div className="panel login-panel"><h2>Sign in to begin</h2><Account session={null}/></div></div>;
  return <SignedIn key={session.user.id} session={session}/>;
}

function SignedIn({ session }: { session: Session }) {
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { void checkAdmin().then(setAdmin).catch(failure => setError(message(failure))); }, []);
  if (error) return <main className="onboarding-main"><section className="panel"><h1>Account access could not be checked</h1><p role="alert">{error}</p></section></main>;
  if (admin === null) return <div className="loading">Checking your account…</div>;
  if (admin) return <div className="admin-shell"><header className="admin-topbar"><strong>Brahmastra · Content Studio</strong>
    <button className="button outline" onClick={() => void supabase?.auth.signOut({ scope: 'local' })}>Sign out</button></header>
    <main className="admin-main"><Suspense fallback={<p>Opening studio…</p>}><ContentStudio onPublished={() => undefined}/></Suspense></main></div>;
  return <Learner session={session}/>;
}

function Learner({ session }: { session: Session }) {
  const userId = session.user.id;
  const [section, setSection] = useState<Section>(route);
  const [plan, setPlan] = useState<LearningPlan | null>(null);
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [reminder, setReminder] = useState<Reminder>(initialReminder);
  const [reviews, setReviews] = useState<WordReview[]>([]);
  const [vocabulary, setVocabulary] = useState<Word[]>(starterWords);
  const [overview, setOverview] = useState<PracticeOverview | null>(null);
  const [historyRows, setHistoryRows] = useState<PracticeHistory[]>([]);
  const [quizMode, setQuizMode] = useState<QuizMode>('daily');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [account, setAccount] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState('');
  const [day, setDay] = useState(() => dayIn(initialProfile.timezone));
  async function reload() {
    setError('');
    try {
      const [journey, profileResult, reminderResult] = await Promise.all([
        loadJourney(userId), supabase!.from('profiles').select('track,goal,timezone').maybeSingle(),
        supabase!.from('reminders').select('enabled,local_time,weekdays,timezone').maybeSingle(),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (reminderResult.error) throw reminderResult.error;
      setPlan(journey.plan); setReviews(journey.reviews); setVocabulary(journey.vocabulary);
      setProfile(profileResult.data ?? initialProfile); setReminder(reminderResult.data ?? initialReminder);
      if (journey.plan) {
        const [nextOverview,nextHistory] = await Promise.all([
          studyRpc<PracticeOverview>('practice_overview'),studyRpc<PracticeHistory[]>('practice_history')]);
        setOverview(nextOverview); setHistoryRows(nextHistory);
      } else { setOverview(null); setHistoryRows([]); }
      setDay(dayIn(profileResult.data?.timezone ?? initialProfile.timezone));
    } catch (failure) { setError(message(failure)); }
    finally { setReady(true); }
  }
  useEffect(() => { void reload(); }, []);
  useEffect(() => {
    const onRoute = () => { const next = route(); setSection(next); if (next === 'progress') void reload(); };
    const onVisible = () => { if (!document.hidden) void reload(); };
    window.addEventListener('hashchange',onRoute); document.addEventListener('visibilitychange',onVisible);
    window.addEventListener('online',onVisible);
    return () => { window.removeEventListener('hashchange',onRoute); document.removeEventListener('visibilitychange',onVisible); window.removeEventListener('online',onVisible); };
  }, []);
  function navigate(next: Section) {
    setMobileMenu(false); setSection(next); history.pushState(null,'',next === 'home' ? location.pathname : '#' + next);
    if (next === 'progress') void reload();
    window.scrollTo(0,0);
  }
  if (!ready) return <div className="loading">Loading your learning plan…</div>;
  if (error) return <main className="onboarding-main"><section className="panel"><h1>Learning data could not load</h1><p role="alert">{error}</p>
    <button className="button primary" onClick={() => void reload()}>Retry</button></section></main>;
  if (!plan) return <main className="onboarding-main"><NewSetup userId={userId} email={session.user.email} initial={null}
    timezone={profile.timezone} reminder={reminder} saved={async () => { await reload(); navigate('home'); }}/></main>;
  if (!overview) return <div className="loading">Loading progress…</div>;
  if (!overview.placed) return <main className="onboarding-main"><Practice overview={overview} reload={reload} placement/></main>;
  const placementKey = `brahmastra-placement-seen-${userId}`;
  if (overview.placement?.score != null && !localStorage.getItem(placementKey)) return <main className="onboarding-main">
    <section className="panel study-focus"><h1>Your level check</h1><p>{overview.placement.score}/10 correct</p>
      <p>Starting at {overview.placement.result_level} step 1.</p>
      <button className="button primary" onClick={() => { localStorage.setItem(placementKey,'1'); void reload(); }}>Continue to Home <ArrowRight size={17}/></button>
    </section></main>;
  const current = Math.min(overview.step,150);
  const inTier = current <= 10 ? current : current <= 30 ? current-10 : current <= 60 ? current-30 : current <= 100 ? current-60 : current-100;
  const tierSize = current <= 10 ? 10 : current <= 30 ? 20 : current <= 60 ? 30 : current <= 100 ? 40 : 50;
  const assignedStart = ({ Beginner: 1, Foundation: 11, Intermediate: 31, Advanced: 61, Master: 101 } as Record<string,number>)[overview.placement?.result_level ?? 'Beginner'] ?? 1;
  const stepsPassed = Math.max(0, Math.min(151, overview.step) - assignedStart);
  const assignedSteps = 151 - assignedStart;
  const canPractice = overview.step <= 150 && overview.last_advanced !== overview.today;
  const period = quizMode === 'weekly' ? weekStart(day) : day;
  return <div className="shell" data-theme={plan.theme ?? 'violet'}>
    <aside className="sidebar"><button className="brand" onClick={() => navigate('home')}><span className="brand-logo"><Zap size={24}/></span><strong>Brahmastra</strong></button>
      <nav className="desktop-nav" aria-label="Main navigation">{navigation.map(({id,label,icon:Icon}) => <button key={id} className={section === id ? 'nav-item active' : 'nav-item'} onClick={() => navigate(id)}><Icon size={20}/><span>{label}</span></button>)}</nav>
      <nav className="mobile-nav" aria-label="Mobile navigation">{navigation.filter(item => ['home','leaderboard','quiz','games'].includes(item.id)).map(({id,label,icon:Icon}) =>
        <button key={id} className={section === id ? 'mobile-nav-item active' : 'mobile-nav-item'} onClick={() => navigate(id)}><Icon size={21}/><span>{label === 'Daily Quiz' ? 'Quiz' : label === 'Leaderboard' ? 'Ranks' : label}</span></button>)}
        <button className={mobileMenu ? 'mobile-nav-item active' : 'mobile-nav-item'} aria-label="More sections" aria-expanded={mobileMenu}
          aria-controls="mobile-more-menu" onClick={() => setMobileMenu(value => !value)}><Menu size={21}/><span>More</span></button></nav>
      {mobileMenu && <><button className="mobile-menu-shade" aria-label="Close more sections" onClick={() => setMobileMenu(false)}/>
        <div className="mobile-more" id="mobile-more-menu" role="group" aria-label="More sections">
          <div className="mobile-more-heading"><strong>Explore more</strong><button onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={19}/></button></div>
          {navigation.filter(item => !['home','leaderboard','quiz','games'].includes(item.id)).map(({id,label,icon:Icon}) =>
            <button key={id} onClick={() => navigate(id)}><Icon size={20}/><span>{label}</span><ArrowRight size={16}/></button>)}
        </div></>}
    </aside>
    <main className="workspace"><div className="container"><header className="topbar"><div className="top-location"><Target size={18}/><span>{navigation.find(item => item.id === section)?.label ?? 'Preferences'}</span></div>
      <button className="mobile-brand" onClick={() => navigate('home')}><span className="brand-logo"><Zap size={19}/></span>Brahmastra</button>
      <button className="account-avatar" onClick={() => setAccount(true)} aria-label="Your account">{session.user.email?.charAt(0).toUpperCase() ?? 'U'}</button></header>
      {section === 'home' && <><div className="intro"><p className="date-label">{overview.today}</p><h1>Today Goal</h1><p>{plan.minutes} questions · {overview.level} {inTier}/{tierSize}</p></div>
        <section className="panel study-focus"><h2>{overview.step > 150 ? 'All 150 steps complete' : `Current level · ${overview.level} ${inTier}/${tierSize}`}</h2>
          <p>{overview.step > 150 ? 'You completed Master 50.' : canPractice ? 'Continue today’s questions at your own pace.' : 'The next step opens on your next study day.'}</p>
          {overview.step <= 150 && <button className="button primary" onClick={() => navigate('practice')}>{canPractice ? 'Continue' : 'Review today'} <ArrowRight size={17}/></button>}</section>
        <div className="dashboard-grid"><section className="panel study-focus"><h2>Latest Practice Score</h2><strong>{historyRows.find(row => row.score != null)?.score == null ? '—' : `${historyRows.find(row => row.score != null)?.score}/${historyRows.find(row => row.score != null)?.total}`}</strong></section>
          <section className="panel study-focus"><h2>Daily Quiz</h2><button className="button outline" onClick={() => navigate('quiz')}>Open quiz</button></section></div></>}
      {section === 'practice' && <Practice key={overview.attempt?.id ?? 'new'} overview={overview} reload={reload}/>}
      {section === 'progress' && <div className="journey-page"><header className="intro"><h1>Progress</h1><p>{overview.step > 150 ? 'Assigned practice path complete' : `${overview.level} ${inTier}/${tierSize}`}</p></header>
        <div className="panel study-focus"><h2>Practice steps passed</h2><strong>{stepsPassed}/{assignedSteps}</strong>
          <p>{assignedStart > 1 ? `Your level check placed you at ${overview.placement?.result_level}. Earlier steps were not assigned. ` : ''}Progress is shared across your devices.</p></div>
        <div className="studio-coverage">{[['Beginner',1,10],['Foundation',11,30],['Intermediate',31,60],['Advanced',61,100],['Master',101,150]].map(([name,start,end]) =>
          <div key={name}><span>{name}</span><strong>{Number(end) < assignedStart ? 'Placed ahead' : `${Math.min(Number(end)-Number(start)+1,Math.max(0,overview.step-Number(start)))}/${Number(end)-Number(start)+1}`}</strong></div>)}</div>
        <section className="panel study-focus"><h2>Recent practice</h2>{historyRows.length ? historyRows.slice(0,20).map(row =>
          <div key={`${row.day}-${row.attempt}`}><span>{row.day} · Step {row.step} · Attempt {row.attempt}</span>
            <strong> {row.score == null ? 'In progress' : `${row.score}/${row.total} · ${row.passed ? 'Passed' : 'Retry'}`}</strong></div>) : <p>Start today’s practice to see your history.</p>}</section></div>}
      {section === 'quiz' && <QuizView key={quizMode+period} period={period} mode={quizMode} changeMode={setQuizMode} profile={profile} userId={userId} ready onFinish={() => void reload()}/>}
      {section === 'knowledge' && <DailyKnowledge/>}
      {section === 'words' && <DailyWords userId={userId} timezone={profile.timezone} reviews={reviews} vocabulary={vocabulary} refresh={reload}/>}
      {section === 'games' && <Games plan={{...plan,start_level:overview.level === 'Complete' ? 'Master' : overview.level as Level}} words={vocabulary}/>}
      {section === 'leaderboard' && <Leaderboard opted={plan.leaderboard} settings={() => navigate('setup')}/>}
      {section === 'setup' && <NewSetup userId={userId} email={session.user.email} initial={plan} timezone={profile.timezone} reminder={reminder}
        back={() => navigate('settings')} saved={async () => { await reload(); navigate('settings'); setNotice('Preferences saved for future assignments.'); }}/>}
      {section === 'settings' && <Settings userId={userId} email={session.user.email} profile={profile} reminder={reminder} refresh={reload}
        notify={setNotice} install={() => undefined} installed account={() => setAccount(true)} placement={() => navigate('setup')}/>}
      <footer className="footer">Brahmastra Learning Studio</footer></div></main>
      {notice && <div className="toast" role="status"><span>{notice}</span><button onClick={() => setNotice('')}>Close</button></div>}
      {account && <div className="modal" role="dialog" aria-modal="true" aria-label="Account"><div className="modal-heading"><h2>Account</h2><button onClick={() => setAccount(false)}>Close</button></div><Account session={session}/></div>}
  </div>;
}

function Account({ session }: { session: Session | null }) {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setPending(true); setError('');
    try {
      if (!supabase) throw new Error('Cloud account sync is unavailable.');
      if (sent) { const result = await supabase.auth.verifyOtp({ email,token,type:'email' }); if (result.error) throw result.error; }
      else { const result = await supabase.auth.signInWithOtp({ email,options:{emailRedirectTo:new URL(import.meta.env.BASE_URL,document.baseURI).href} });
        if (result.error) throw result.error; setSent(true); }
    } catch (failure) { setError(message(failure)); }
    finally { setPending(false); }
  }
  if (session) return <div className="form-stack"><p>Signed in as {session.user.email}</p><button className="button outline" disabled={pending} onClick={async () => {
    setPending(true); await disableDevicePush().catch(() => undefined); await supabase?.auth.signOut({ scope:'local' }); setPending(false);
  }}>Sign out</button></div>;
  return <form className="form-stack" onSubmit={submit}><p>{sent ? 'Check your email and enter the verification code.' : 'Use the same email on all your devices.'}</p>
    {!sent ? <label>Email<input required type="email" value={email} onChange={event => setEmail(event.target.value.trim())}/></label>
      : <label>Verification code<input required inputMode="numeric" value={token} onChange={event => setToken(event.target.value.trim())}/></label>}
    {error && <p role="alert" className="inline-error">{error}</p>}<button className="button primary" disabled={pending}>{pending ? 'Please wait…' : sent ? 'Verify' : 'Send sign-in email'}</button></form>;
}
