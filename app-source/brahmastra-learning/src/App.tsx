import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowRight, Bell, BookOpen, CalendarDays, Check, Compass,
  Download, Flame, House, Lightbulb, ListChecks, Menu, Settings2,
  ShieldCheck, Sparkles, Target, Trophy, UserRound, X, Zap,
} from 'lucide-react';
import { Leaderboard, Setup } from './Journey';
import { loadJourney, saveJourney, writingLessons, words as starterWords } from './journey';
import type { Word } from './journey';
import {
  addDays, dayIn, disableDevicePush, initialArticles, initialLessons, initialProfile,
  initialReminder, loadDashboard, recordLesson, setStartingLevel, streakDays, supabase, weekStart, worker,
} from './api';
import { LessonView, Lessons, Knowledge } from './Lessons';
import { QuizView } from './QuizView';
import { Placement } from './Placement';
import { checkAdmin } from './adminApi';
import { Settings } from './Settings';
import { message, SpeakButton } from './ui';
import { CourseHome, DashboardStickers, PlanSticker, ProgressTracker, StudyLessons } from './StudyDashboard';
import { studyRpc, type StudyCourse } from './study';
import { DailyKnowledge, DailyWords } from './DailyContent';
import { Games } from './Games';
import { stopSpeech } from './speech';
import { levels, type LearningPlan, type WordReview, type Lesson, type QuizMode, type Section, type Track } from './types';

const ContentStudio = lazy(() => import('./ContentStudio').then(module => ({ default: module.ContentStudio })));
const CoursePilot = lazy(() => import('./pilot/CoursePilot'));

const navigation = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'learn', label: 'Lessons', icon: BookOpen },
  { id: 'quiz', label: 'Daily Quiz', icon: ListChecks },
  { id: 'knowledge', label: 'GK & Skills', icon: Lightbulb },
  { id: 'progress', label: 'Progress', icon: Target },
  { id: 'settings', label: 'Profile', icon: Settings2 },
  { id: 'words', label: 'Daily Words', icon: Sparkles },
  { id: 'games', label: 'Games', icon: Zap },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
] as const;

function activeSection(): Section {
  const name = location.hash.slice(1);
  return name === 'placement' || name === 'admin' || name === 'setup' ? name : navigation.find((item) => item.id === name)?.id || 'home';
}

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [pilotOpen, setPilotOpen] = useState(() => location.hash === '#course-pilot');
  useEffect(() => {
    const update = () => setPilotOpen(location.hash === '#course-pilot');
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => () => stopSpeech(), [session?.user.id]);
  useEffect(() => {
    if (!supabase) return;
    const subscription = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(current);
      setAuthReady(true);
    }).data.subscription;
    return () => subscription.unsubscribe();
  }, []);
  if (!authReady) return <div className="loading">Opening Brahmastra…</div>;
  if (pilotOpen) return <Suspense fallback={<div className="loading">Opening course pilot…</div>}>
    <CoursePilot key={session?.user.id ?? 'guest'} userId={session?.user.id} />
  </Suspense>;
  if (supabase && !session) return <div className="login-gate"><div className="login-art"><span className="brand-logo"><Zap size={26} /></span><h1>Brahmastra</h1><p>Build professional English and Hindi skills through a course made for you.</p><span>Learn · Write · Speak · Practise</span><SpeakButton text="Hello! Welcome to Brahmastra." lang="en" label="Test sound" /></div><div className="panel login-panel"><h2>Welcome to your learning journey</h2><Account session={null} close={() => undefined} /><a className="button outline" href="#course-pilot">Try the course pilot</a></div></div>;
  return session ? <RoleGate key={session.user.id} session={session} /> : <Workspace key="guest" session={null} />;
}

function RoleGate({ session }: { session: Session }) {
  const [administrator, setAdministrator] = useState<boolean | null>(null);
  const [roleError, setRoleError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setRoleError('');
    checkAdmin().then(allowed => { if (active) setAdministrator(allowed); })
      .catch(failure => { if (active) setRoleError(message(failure)); });
    return () => { active = false; };
  }, [session.user.id, retry]);
  if (roleError) return <main className="onboarding-main"><section className="panel study-focus"><h1>Account access could not be checked</h1>
    <p role="alert">{roleError}</p><button className="button primary" onClick={() => setRetry(value => value + 1)}>Retry</button>
    <button className="text-button" onClick={() => void supabase?.auth.signOut({ scope: 'local' })}>Sign out</button></section></main>;
  if (administrator === null) return <div className="loading" role="status">Checking your account…</div>;
  if (!administrator) return <Workspace session={session} />;
  return <div className="admin-shell">
    <header className="admin-topbar">
      <div className="admin-identity"><span className="brand-logo"><ShieldCheck size={22} /></span>
        <span><strong>Brahmastra</strong><small>Admin dashboard</small></span></div>
      <div className="admin-account"><span>{session.user.email}</span>
        <button className="button outline" onClick={async () => { await supabase?.auth.signOut({ scope: 'local' }); }}>Sign out</button></div>
    </header>
    <main className="admin-main"><Suspense fallback={<p className="loading inline">Opening admin dashboard…</p>}>
      <ContentStudio onPublished={() => undefined} />
    </Suspense></main>
  </div>;
}

function Workspace({ session }: { session: Session | null }) {
  const userId = session?.user.id ?? null;
  const [course, setCourse] = useState<StudyCourse | null>(null);
  const [courseError, setCourseError] = useState('');
  const [plan, setPlan] = useState<LearningPlan | null>(null);
  const [reviews, setReviews] = useState<WordReview[]>([]);
  const [vocabulary, setVocabulary] = useState<Word[]>(starterWords);
  const [planReady, setPlanReady] = useState(!userId);
  const [journeyError, setJourneyError] = useState('');
  async function refreshJourney() {
    if (!userId) return;
    setJourneyError('');
    try { const next = await loadJourney(userId); setPlan(next.plan); setReviews(next.reviews); setVocabulary(next.vocabulary); }
    catch (failure) { setJourneyError(message(failure)); }
    finally { setPlanReady(true); }
  }
  useEffect(() => { void refreshJourney(); }, [userId]);
  const [section, setSection] = useState(activeSection);
  useEffect(() => () => stopSpeech(), [section]);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [quizMode, setQuizMode] = useState<QuizMode>('daily');
  const [browseTrack, setBrowseTrack] = useState<Track>('en');
  const [focusTrack, setFocusTrack] = useState(false);
  const [data, setData] = useState({
    profile: initialProfile, startingLevels: {} as Awaited<ReturnType<typeof loadDashboard>>['startingLevels'], progress: [] as Awaited<ReturnType<typeof loadDashboard>>['progress'],
    results: [] as Awaited<ReturnType<typeof loadDashboard>>['results'],
    reminder: initialReminder, lessons: initialLessons, articles: initialArticles,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [modal, setModal] = useState<'install' | 'account' | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(() =>
    matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
  );

  async function refresh() {
    setError('');
    try { setData(await loadDashboard(userId)); }
    catch (failure) { setError(message(failure)); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    void refresh();
    const visible = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date());
        void refresh();
      }
    };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', visible);
    const tick = window.setInterval(() => setNow(new Date()), 10_000);
    return () => {
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', visible);
      clearInterval(tick);
    };
  }, [userId]);

  useEffect(() => {
    const route = () => { setSection(activeSection()); setLesson(null); setMobileMenu(false); };
    const install = (event: Event) => { event.preventDefault(); setInstallEvent(event as InstallEvent); };
    const appInstalled = () => { setInstalled(true); setInstallEvent(null); setModal(null); };
    window.addEventListener('hashchange', route);
    window.addEventListener('beforeinstallprompt', install);
    window.addEventListener('appinstalled', appInstalled);
    return () => {
      window.removeEventListener('hashchange', route);
      window.removeEventListener('beforeinstallprompt', install);
      window.removeEventListener('appinstalled', appInstalled);
    };
  }, []);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(''), 5000);
    return () => clearTimeout(timer);
  }, [status]);

  const { profile, startingLevels, progress, results, reminder, lessons, articles } = data;
  const allLessons = [...lessons, ...writingLessons.filter(item => !lessons.some(existing => existing.id === item.id))];
  const today = dayIn(profile.timezone, now);
  async function refreshCourse() {
    if (!userId || !plan) return;
    setCourseError('');
    try { setCourse(await studyRpc<StudyCourse>('get_study_course')); }
    catch (failure) { setCourseError(message(failure)); }
  }
  useEffect(() => {
    void refreshCourse();
    const sync = () => { if (!document.hidden) void refreshCourse(); };
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
    };
  }, [userId, plan, today]);
  const dailyResult = results.find((result) => result.day === today);
  const completed = new Set(progress.map((item) => item.lesson_id));
  const activity = new Set([...progress.map((item) => item.completed_day), ...results.map((result) => result.day)]);
  const streak = streakDays(activity, today);

  useEffect(() => {
    if (userId || !reminder.enabled) return;
    const currentDay = dayIn(reminder.timezone, now);
    const weekDay = new Date(currentDay + 'T00:00:00Z').getUTCDay();
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: reminder.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(now);
    if (!reminder.weekdays.includes(weekDay) || clock !== reminder.local_time.slice(0, 5)) return;
    const stamp = currentDay + clock;
    if (localStorage.getItem('brahmastra-last-local-reminder') === stamp) return;
    localStorage.setItem('brahmastra-last-local-reminder', stamp);
    setStatus('Time to learn. Your daily practice is ready.');
    if ('Notification' in window && Notification.permission === 'granted') {
      void worker().then((registration) => registration.showNotification('Time to learn', {
        body: 'Your Brahmastra practice is ready.', tag: 'brahmastra-guest-reminder',
      })).catch(() => undefined);
    }
  }, [now, userId, reminder]);

  const quizPeriod = quizMode === 'weekly' ? weekStart(today) : today;

  function navigate(next: Section) {
    setMobileMenu(false);
    if (next === 'quiz') setQuizMode('daily');
    if (next === 'learn') {
      setBrowseTrack(profile.track);
      setFocusTrack(false);
    }
    setSection(next);
    setLesson(null);
    history.pushState(null, '', next === 'home' ? location.pathname : '#' + next);
    window.scrollTo(0, 0);
  }

  function openLesson(item: Lesson) {
    const current = course?.days.find(day => !day.completed_on)?.tasks.find(task => !task.completed_on);
    if (userId && !completed.has(item.id) && current?.lesson_id !== item.id) return;
    if (section !== 'learn') navigate('learn');
    setBrowseTrack(item.track);
    setFocusTrack(true);
    setLesson(item);
    window.scrollTo(0, 0);
  }

  function openTrack(track: Track) {
    navigate('learn');
    setBrowseTrack(track);
    setFocusTrack(true);
  }

  async function install() {
    if (!installEvent) { setModal('install'); return; }
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } catch { setModal('install'); }
    finally { setInstallEvent(null); }
  }

  const preferredLessons = allLessons.filter((item) => item.track === profile.track);
  const startLevel = startingLevels[profile.track];
  const recommendedLessons = preferredLessons.filter((item) => levels.indexOf(item.level) >= levels.indexOf(startLevel ?? 'Beginner'));
  const nextLesson = recommendedLessons.find((item) => !completed.has(item.id)) ?? recommendedLessons[0] ?? preferredLessons[0];
  const trackLessons = lesson ? allLessons.filter((item) => item.track === lesson.track) : [];
  const activeIndex = lesson ? trackLessons.findIndex((item) => item.id === lesson.id) : -1;
  const nextTask = course?.days.find(day => !day.completed_on)?.tasks.find(task => !task.completed_on);
  const following = userId ? allLessons.find(item => item.id === nextTask?.lesson_id && item.id !== lesson?.id) : activeIndex < 0 ? undefined : trackLessons.slice(activeIndex + 1).find((item) => !completed.has(item.id));
  const friendlyDate = new Intl.DateTimeFormat('en-IN', {
    timeZone: profile.timezone, weekday: 'long', day: 'numeric', month: 'long',
  }).format(now);

  if (userId && (!planReady || loading || journeyError || !plan)) return <div className="onboarding-gate">
    <header className="admin-topbar"><div className="admin-identity"><span className="brand-logo"><Zap size={22} /></span>
      <span><strong>Brahmastra</strong><small>Set up your course</small></span></div>
      <button className="button outline" onClick={() => void supabase?.auth.signOut({ scope: 'local' })}>Sign out</button>
    </header>
    <main className="onboarding-main">{!planReady || loading ? <p className="loading inline" role="status">Loading your course setup…</p>
      : journeyError || error ? <section className="panel"><h1>Course setup could not load</h1>
        <p role="alert">{journeyError || error}</p><button className="button primary" onClick={() => { void refreshJourney(); void refresh(); }}>Retry</button></section>
      : <Setup userId={userId} email={session?.user.email} initial={null} timezone={profile.timezone} reminder={reminder}
          save={async next => { setPlan(next); await refresh(); navigate('home'); }} />}</main>
  </div>;

  return <div className="shell" data-theme={plan?.theme ?? 'violet'}>
    <button className="skip-content" onClick={() => document.getElementById('learning-content')?.focus()}>Skip to learning content</button>
    <aside className="sidebar">
      <button className="brand" onClick={() => navigate('home')} aria-label="Brahmastra home">
        <span className="brand-logo"><Zap size={24} fill="currentColor" /></span>
        <span><strong>Brahmastra</strong><small>Learning Studio</small></span>
      </button>
      <nav className="desktop-nav" aria-label="Main navigation">
        {navigation.filter(item => userId || !['words','games','leaderboard','progress'].includes(item.id)).map(({ id, label, icon: Icon }) =>
          <button className={section === id ? 'nav-item active' : 'nav-item'} key={id}
            aria-current={section === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <Icon size={20} /><span>{label}</span>
          </button>)}
      </nav>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.filter(item => (userId ? ['home','learn','quiz','games'] : ['home','learn','quiz','knowledge']).includes(item.id)).map(({id,label,icon:Icon}) =>
          <button className={section===id?'mobile-nav-item active':'mobile-nav-item'} key={id}
            aria-current={section===id?'page':undefined} onClick={()=>navigate(id)}>
            <Icon size={21} aria-hidden="true"/><span>{label==='Daily Quiz'?'Quiz':label==='GK & Skills'?'GK':label}</span>
          </button>)}
        <button className={mobileMenu || !['home','learn','quiz',userId?'games':'knowledge'].includes(section)?'mobile-nav-item active':'mobile-nav-item'}
          aria-label="More sections" aria-expanded={mobileMenu} aria-controls="mobile-more-menu" onClick={()=>setMobileMenu(value=>!value)}>
          <Menu size={21} aria-hidden="true"/><span>More</span>
        </button>
      </nav>
      {mobileMenu&&<><button className="mobile-menu-shade" aria-label="Close more sections" onClick={()=>setMobileMenu(false)}/>
        <div className="mobile-more" id="mobile-more-menu" role="group" aria-label="More sections">
          <div className="mobile-more-heading"><strong>Explore more</strong><button onClick={()=>setMobileMenu(false)} aria-label="Close menu"><X size={19}/></button></div>
          {navigation.filter(item=>!['home','learn','quiz',userId?'games':'knowledge'].includes(item.id) && (userId || !['words','games','leaderboard','progress'].includes(item.id))).map(({id,label,icon:Icon})=>
            <button key={id} onClick={()=>navigate(id)} aria-current={section===id?'page':undefined}><Icon size={20}/><span>{label}</span><ArrowRight size={16}/></button>)}
        </div></>}
      <div className="sidebar-bottom">
        <button className="study-reminder" onClick={() => navigate('settings')}>
          <span className="alarm-icon"><Bell size={18} /></span>
          <span><strong>Study reminder</strong><small>{reminder.enabled ? reminder.local_time.slice(0, 5) + ' · Scheduled' : 'Set a time to learn'}</small></span>
          <ArrowRight size={15} />
        </button>
      </div>
    </aside>

    <main className="workspace" id="learning-content" tabIndex={-1}>
      <div className={`container${section === 'home' ? ' dashboard-canvas' : ''}`}>
        {section === 'home' && <DashboardStickers />}
        <header className="topbar">
          <div className="top-location"><BookOpen size={17} /><span>{section === 'admin' ? 'Content Studio' : section === 'placement' ? 'Level check' : section === 'setup' ? 'Course preferences' : navigation.find((entry) => entry.id === section)?.label}</span></div>
          <button className="mobile-brand" onClick={() => navigate('home')}><span className="brand-logo"><Zap size={19} fill="currentColor" /></span>Brahmastra</button>
          <div className="header-actions">
            {!installed && <button className="button outline install-button" onClick={install}><Download size={17} /> <span>Install app</span></button>}
            <button className="account-avatar" onClick={() => setModal('account')} aria-label={session ? 'Your account' : 'Sign in'}>
              {session?.user.email ? session.user.email.charAt(0).toUpperCase() : <UserRound size={20} />}
            </button>
          </div>
        </header>
        {error && <div className="notice error" role="alert"><span>{error}</span><button className="text-button" onClick={refresh}>Retry</button></div>}

        {userId && plan && section === 'setup' && <Setup userId={userId} email={session?.user.email} initial={plan} timezone={profile.timezone} reminder={reminder}
          course={course} lessons={allLessons} progress={progress} back={() => navigate('settings')} save={async next => {
            setPlan(next);
            await refresh();
            navigate('settings');
            setStatus('Course preferences saved.');
          }} />}
        {(!userId || plan) && section === 'home' && (plan ? (course && <CourseHome plan={plan} course={course} lessons={allLessons} progress={progress} open={openLesson} go={navigate} />) : <>
          <div className="intro guest-plan">
            <div>
              <p className="date-label"><CalendarDays size={15} /> {friendlyDate}</p>
              <h1>Today’s learning plan</h1>
              <p>Build confidence in English and Hindi, one lesson at a time.</p>
            </div>
            <PlanSticker />
          </div>
          <section className="hero" aria-label="Continue learning">
            <div className="hero-copy">
              <span className="hero-label"><Sparkles size={15} /> {nextLesson?.track === 'hi' ? 'HINDI' : 'ENGLISH'} · {nextLesson?.level || 'BEGINNER'}</span>
              <h2>{nextLesson?.title || 'Choose a lesson'}</h2>
              <p>{nextLesson?.description || 'Open a track to get started.'}</p>
              <button className="button hero-button" onClick={() => nextLesson ? openLesson(nextLesson) : navigate('learn')}>
                {nextLesson && completed.has(nextLesson.id) ? 'Review lesson' : completed.size ? 'Continue learning' : 'Start lesson'} <ArrowRight size={18} />
              </button>
            </div>
            <div className="hero-art" aria-hidden="true">
              <span className="orbit orbit-one" /><span className="orbit orbit-two" /><span className="orbit orbit-three" />
              <span className="letter-card latin-card">Aa</span><span className="letter-card hindi-card">अ</span>
              <Sparkles className="art-star" size={41} /><span className="art-dot" /><span className="art-dot second" />
            </div>
          </section>

          <button className="feature-card onboarding-card" onClick={() => navigate('placement')}>
            <span className="feature-icon"><Compass size={21} /></span>
            <span><strong>{startLevel ? `${profile.track === 'hi' ? 'Hindi' : 'English'} starting level · ${startLevel}` : 'Find your starting level'}</strong>
              <small>{startLevel ? 'Retake the level check or choose another level' : 'Choose English or Hindi. Take a short check or pick a level.'}</small></span>
            <ArrowRight size={19} />
          </button>
          <div className="dashboard-grid">
            <section>
              <div className="section-heading"><div><h2>Language tracks</h2><p>Read, write and speak at your own pace.</p></div></div>
              <div className="track-grid">
                {(['en', 'hi'] as const).map((track) => {
                  const all = allLessons.filter((item) => item.track === track);
                  return <TrackCard key={track} track={track} total={all.length}
                    done={all.filter((item) => completed.has(item.id)).length} open={() => openTrack(track)} />;
                })}
              </div>
            </section>
            <section>
              <div className="section-heading"><div><h2>Daily practice</h2><p>A short check-in for today.</p></div></div>
              <button className="quiz-card cartoon-card cartoon-peach" onClick={() => navigate('quiz')}>
                <span className="quiz-icon dashboard-sticker card-sticker" aria-hidden="true"><ListChecks size={25} /></span>
                <strong>Daily Quiz</strong>
                <span>{dailyResult ? `Score ${dailyResult.score}/${dailyResult.total} · Review your answers` : 'Daily review questions'}</span>
                <span className="card-link">{dailyResult ? 'See results' : 'Start quiz'} <ArrowRight size={17} /></span>
              </button>
              <button className="text-button weekly-link" onClick={() => { navigate('quiz'); setQuizMode('weekly'); }}>
                Weekly Test <ArrowRight size={16} />
              </button>
            </section>
          </div>
          <div className="dashboard-grid lower">
            <section>
              <div className="section-heading"><div><h2>Your progress</h2><p>Keep building your study habit.</p></div></div>
              <div className="stats">
                <div><span className="stat-icon peach"><Flame size={20} /></span><strong>{streak} {streak === 1 ? 'day' : 'days'}</strong><small>Current streak</small></div>
                <div><span className="stat-icon violet"><Trophy size={20} /></span><strong>{progress.length}</strong><small>Lessons completed</small></div>
                <div><span className="stat-icon mint"><Target size={20} /></span><strong>{profile.goal} min</strong><small>Daily goal</small></div>
              </div>
              <div className="week-strip" aria-label="Practice activity in the last seven days">
                {Array.from({ length: 7 }, (_, index) => addDays(today, index - 6)).map((day) => <span className={activity.has(day) ? 'day-done' : ''} key={day} title={day}>
                  <small>{new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z'))}</small>
                  {activity.has(day) ? <Check size={16} aria-label="Completed" /> : <span className="day-dot" />}
                </span>)}
              </div>
            </section>
            <section>
              <div className="section-heading"><div><h2>Everyday skills</h2><p>Practise something useful.</p></div></div>
              <button className="feature-card cartoon-card cartoon-blue" onClick={() => navigate('knowledge')}>
                <span className="feature-icon dashboard-sticker card-sticker" aria-hidden="true"><Lightbulb size={21} /></span><span><strong>GK & Skills</strong><small>Explore short reads and activities</small></span><ArrowRight size={19} />
              </button>
            </section>
          </div>
        </>)}

        {section === 'admin' && <div className="panel studio-denied"><h1>Content Studio</h1><p>Content Studio is available to approved administrators.</p></div>}
        {section === 'placement' && (!loading || !userId) && <Placement initialTrack={profile.track} initialLevel={startLevel}
          signedIn={Boolean(userId)} onSignIn={() => setModal('account')} onSave={async (track, level) => {
            if (userId && plan) {
              const updated = { ...plan, language: plan.language==='both' ? 'both' as const : track, start_level: level,
                target_level: levels[Math.max(levels.indexOf(level),levels.indexOf(plan.target_level))] };
              await saveJourney(userId,updated,reminder,profile.timezone);
              setPlan(updated);
            } else await setStartingLevel(userId, track, level);
            setData(current => ({ ...current, profile: { ...current.profile, track }, startingLevels: { ...current.startingLevels, [track]: level } }));
            navigate('home');
            setStatus(`Starting level saved · ${level}`);
          }} />}
        {section === 'placement' && loading && userId && <p className="loading inline">Loading your learning preferences…</p>}
        {userId && plan && ['home','learn','progress'].includes(section) && !course && !courseError && <p className="loading inline" role="status">Preparing your learning plan…</p>}
        {courseError && ['home','learn','progress'].includes(section) && <div className="notice error" role="alert"><span>{courseError}</span><button className="text-button" onClick={refreshCourse}>Retry</button></div>}
        {userId && plan && course && section === 'progress' && <ProgressTracker plan={plan} course={course} lessons={allLessons} progress={progress} results={results} reviews={reviews} timezone={profile.timezone} settings={() => navigate('setup')}/>}
        {section === 'learn' && !lesson && <a className="button outline pilot-lesson-entry" href="#course-pilot">
          <BookOpen size={17} /> Try the course pilot
        </a>}
        {(!userId || plan) && section === 'learn' && (lesson
          ? <LessonView key={lesson.id} userId={userId} lesson={lesson} done={completed.has(lesson.id)} back={() => setLesson(null)} onNext={following ? () => openLesson(following) : undefined} complete={async () => {
            await recordLesson(userId, lesson, today);
            await Promise.all([refresh(), refreshCourse()]);
            setStatus('Lesson assessment passed.');
          }} />
          : userId && plan ? (course && <StudyLessons plan={plan} course={course} lessons={allLessons} progress={progress} open={openLesson}/>)
          : <Lessons lessons={allLessons} completed={completed} track={focusTrack ? browseTrack : profile.track} setTrack={(value) => { setBrowseTrack(value); setFocusTrack(true); }} open={openLesson} />)}
        {(!userId || plan) && section === 'quiz' && <QuizView key={quizMode + quizPeriod} period={quizPeriod} mode={quizMode} changeMode={setQuizMode}
          profile={profile} existing={quizMode === 'daily' ? dailyResult : undefined} userId={userId} ready={!loading}
          onFinish={() => { void refresh(); }} />}
        {section === 'knowledge' && (userId && plan ? <DailyKnowledge/> : <Knowledge articles={articles}/>)}
        {userId && plan && section === 'words' && <DailyWords userId={userId} timezone={profile.timezone} reviews={reviews} vocabulary={vocabulary} refresh={refreshJourney} />}
        {userId && plan && section === 'games' && <Games plan={plan} words={vocabulary} lessons={allLessons} />}
        {userId && plan && section === 'leaderboard' && <Leaderboard opted={plan.leaderboard} settings={() => navigate('setup')} />}
        {section === 'settings' && <Settings key={JSON.stringify([profile, reminder])} userId={userId} profile={profile} reminder={reminder}
          email={session?.user.email} refresh={refresh} notify={setStatus} install={install} installed={installed} account={() => setModal('account')} placement={() => navigate('setup')} />}

        <footer className="footer">Brahmastra Learning Studio</footer>
      </div>
    </main>

    {status && <div className="toast" role="status"><Check size={19} />{status}<button className="icon-button" aria-label="Dismiss message" onClick={() => setStatus('')}><X size={17} /></button></div>}
    {modal && <Dialog title={modal === 'install' ? 'Install Brahmastra' : 'Your account'} close={() => setModal(null)}>
      {modal === 'install' ? <div className="install-help">
        <p>Install from this page to launch Brahmastra like an app.</p>
        <p><strong>Android or laptop</strong><br />Open the browser menu and select “Install app” or “Add to Home screen” in a supported browser.</p>
        <p><strong>iPhone or iPad</strong><br />In Safari, tap Share, then Add to Home Screen.</p>
      </div> : <Account session={session} close={() => setModal(null)} />}
    </Dialog>}
  </div>;
}

function TrackCard({ track, total, done, open }: { track: Track; total: number; done: number; open: () => void }) {
  return <button className={`track-card cartoon-card ${track === 'en' ? 'english' : 'hindi cartoon-mint'}`} onClick={open}>
    <span className="track-symbol dashboard-sticker card-sticker" aria-hidden="true">{track === 'en' ? 'Aa' : 'अ'}</span>
    <strong>{track === 'en' ? 'English' : 'हिन्दी'}</strong>
    <span>{track === 'en' ? 'English writing & speaking' : 'हिंदी लिखना और बोलना'}</span>
    <span className="track-progress"><span className="progress-bar"><i style={{ width: `${total ? done / total * 100 : 0}%` }} /></span><small>{done}/{total}</small></span>
    <span className="card-link">View lessons <ArrowRight size={16} /></span>
  </button>;
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="modal" aria-labelledby="dialog-title"
    onCancel={(event) => { event.preventDefault(); close(); }}
    onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="modal-heading"><h2 id="dialog-title">{title}</h2><button className="icon-button" autoFocus aria-label="Close dialog" onClick={close}><X size={21} /></button></div>
    {children}
  </dialog>;
}

function Account({ session, close }: { session: Session | null; close: () => void }) {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      if (!supabase) return;
      if (sent) {
        const response = await supabase.auth.verifyOtp({ email, token, type: 'email' });
        if (response.error) throw response.error;
        close();
      } else {
        const emailRedirectTo = new URL(import.meta.env.BASE_URL, document.baseURI).href;
        const response = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo } });
        if (response.error) throw response.error;
        setSent(true);
      }
    } catch (failure) { setError(message(failure)); }
    finally { setPending(false); }
  }
  async function signOut() {
    setPending(true);
    setError('');
    try {
      await disableDevicePush().catch(() => undefined);
      const response = await supabase?.auth.signOut({ scope: 'local' });
      if (response?.error) throw response.error;
      close();
    } catch (failure) { setError(message(failure)); }
    finally { setPending(false); }
  }
  if (session) return <div className="form-stack"><p>Signed in as <strong>{session.user.email}</strong>.</p>
    {error && <p role="alert" className="inline-error">{error}</p>}
    <button className="button outline" onClick={signOut} disabled={pending}>Sign out</button>
  </div>;
  if (!supabase) return <div className="form-stack"><p>You’re using this device’s guest profile. Cloud account sync will be available once the Supabase project is connected.</p><button className="button primary" onClick={close}>Continue as guest</button></div>;
  return <form className="form-stack" onSubmit={submit}>
    <p>{sent ? `Check ${email} and open the sign-in link. If the email includes a code, you can enter it here.` : 'Use the same email on your phone and laptop to sync progress.'}</p>
    {!sent ? <label>Email<input type="email" autoComplete="email" value={email} required onChange={(event) => setEmail(event.target.value.trim())} placeholder="you@example.com" /></label>
      : <label>Verification code<input type="text" pattern="[0-9]{6,10}" inputMode="numeric" autoComplete="one-time-code" value={token} required onChange={(event) => setToken(event.target.value.trim())} /></label>}
    {error && <p role="alert" className="inline-error">{error}</p>}
    <button className="button primary" disabled={pending}>{pending ? 'Please wait…' : sent ? 'Verify and sign in' : 'Send sign-in email'}</button>
    {sent && <button type="button" className="text-button" onClick={() => { setSent(false); setToken(''); setError(''); }}>Use a different email or resend</button>}
  </form>;
}
