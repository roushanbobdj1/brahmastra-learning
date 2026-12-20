import { refreshApp } from './appUpdates';
import { UiText, UiLanguageProvider, translateUi } from './learnerLanguage';
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowRight, PenLine, House, ListChecks, Lightbulb, Target, Settings2, Sparkles, Zap, Trophy, Gamepad2, X, Newspaper, CloudDownload, RotateCcw, Medal, ShieldCheck, LogOut, Calculator } from 'lucide-react';
import { supabase, initialProfile, initialReminder, dayIn, weekStart, disableDevicePush } from './api';
import { loadJourney, loadVocabulary, type Word, type VocabularyScope } from './journey';
import { Practice, type PracticeOverview, type Feedback } from './Practice';
import { useOnline } from './useOnline';
import { forgetOfflineOwner, guestOwner, savedOfflineOwner, syncOffline, syncOfflineLevel } from './offlineStore';
import { LearnerDashboard, type PracticeHistory } from './LearnerDashboard';
import { checkAdmin } from './adminApi';
import { studyRpc } from './study';
import { getLevelDashboard, type LevelDashboardData } from './levelPath';
import { LevelHome, LevelProgress } from './LevelLearning';
import { message } from './ui';
import { StartupLoader } from './StartupLoader';
import { CartoonMobileTab } from './CartoonMobileTab';
import { LoginPage } from './LoginPage';
import {LiveDataProvider,LiveConnection,useLiveData,useLearnerPresence} from './liveSync';
import type { LearningPlan, Profile, Reminder, QuizMode, Level } from './types';

const NewSetup = lazy(() => import('./NewSetup').then(module => ({ default: module.NewSetup })));
const QuizView = lazy(() => import('./QuizView').then(module => ({ default: module.QuizView })));
const CurrentAffairs = lazy(() => import('./CurrentAffairs').then(module => ({ default: module.CurrentAffairs })));
const DailyKnowledge = lazy(() => import('./DailyContent').then(module => ({ default: module.DailyKnowledge })));
const WordCourse = lazy(() => import('./WordCourse').then(module => ({ default: module.WordCourse })));
const MathLab = lazy(() => import('./MathLab').then(module => ({ default: module.MathLab })));
const Games = lazy(() => import('./Games').then(module => ({ default: module.Games })));
const Settings = lazy(() => import('./Settings').then(module => ({ default: module.Settings })));
const WritingPractice = lazy(() => import('./WritingPractice').then(module => ({ default: module.WritingPractice })));
const Leaderboard = lazy(() => import('./Leaderboard').then(module => ({ default: module.Leaderboard })));
const ProgressPage = lazy(() => import('./ProgressPage').then(module => ({ default: module.ProgressPage })));
const OfflinePage = lazy(() => import('./OfflinePage').then(module => ({ default: module.OfflinePage })));
const MistakeCenter = lazy(() => import('./LearningExtras').then(module => ({default:module.MistakeCenter})));
const Achievements = lazy(() => import('./LearningExtras').then(module => ({default:module.Achievements})));
const MasterHub=lazy(()=>import('./MasterHub').then(module=>({default:module.MasterHub})));
import { LevelPathPractice } from './LevelPathPractice';

const levelPathBuildEnabled=import.meta.env.VITE_LEVEL_PATH_ENABLED==='true';
const ContentStudio = lazy(() => import('./ContentStudio').then(module => ({ default: module.ContentStudio })));
const navigation = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'practice', label: 'Practice', icon: Target },
  { id: 'math', label: 'Math Speed Lab', icon: Calculator },
  { id: 'current-affairs', label: 'Current Affairs', icon: Newspaper },
  { id: 'quiz', label: 'Daily Quiz', icon: ListChecks },
  { id: 'knowledge', label: 'GK & Skills', icon: Lightbulb },
  { id: 'words', label: 'Daily Words', icon: Sparkles },
  { id: 'writing', label: 'Application Writing', icon: PenLine },
  { id: 'revision', label: 'Mistake Center', icon: RotateCcw },
  { id: 'achievements', label: 'Achievements', icon: Medal },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'progress', label: 'Progress', icon: Trophy },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'offline', label: 'Offline & Downloads', icon: CloudDownload },
  { id: 'settings', label: 'Profile', icon: Settings2 },
] as const;
type Section = typeof navigation[number]['id'] | 'setup';
const mobilePrimary: Section[] = ['home', 'practice', 'current-affairs', 'quiz'];
function route(): Section {
  const key = location.hash.slice(1);
  if(key==='practice-beta') return 'practice';
  return key === 'setup' || navigation.some(item => item.id === key) ? key as Section : 'home';
}

const publicTitle = document.title;
const metaDescription = document.querySelector<HTMLMetaElement>('meta[name="description"]');
const publicDescription = metaDescription?.content || '';
function usePrivatePage(label: string | null) {
  useEffect(() => {
    if (!label) return;
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    document.title = label + ' | Brahmastra Learning';
    if (metaDescription) metaDescription.content = label + ' in your Brahmastra Learning account.';
    if (robots) robots.content = 'noindex,nofollow';
    return () => {
      document.title = publicTitle;
      if (metaDescription) metaDescription.content = publicDescription;
      if (robots) robots.content = 'index,follow';
    };
  }, [label]);
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const online=useOnline();
  const [offlineOpen,setOfflineOpen]=useState(()=>!navigator.onLine);
  usePrivatePage(offlineOpen || !online ? 'Offline & Downloads' : null);
  useEffect(()=>{if(!online)setOfflineOpen(true);},[online]);
  useEffect(()=>{if(!online||!session)return;const owner=session.user.id;const saved=savedOfflineOwner();if(saved&&saved!==owner)forgetOfflineOwner();const sync=()=>{if(!document.hidden){void syncOffline(owner).catch(()=>undefined);void syncOfflineLevel(owner).catch(()=>undefined);}};sync();window.addEventListener('online',sync);document.addEventListener('visibilitychange',sync);return()=>{window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',sync);};},[online,session?.user.id]);
  useEffect(() => {
    if (!supabase) return;
    const subscription = supabase.auth.onAuthStateChange((event, current) => { if(event==='SIGNED_OUT'){clearHome();if(navigator.onLine)forgetOfflineOwner();}setSession(current); setReady(true); }).data.subscription;
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); }).catch(()=>setReady(true));
    return () => subscription.unsubscribe();
  }, []);
  if (offlineOpen || !online) { const owner=session?.user.id??(!online?savedOfflineOwner():null)??guestOwner;return <OfflinePage key={owner} owner={owner} standalone onBack={()=>{if(navigator.onLine){setOfflineOpen(false);if(!ready)location.reload();}}}/>; }
  if (!ready) return <StartupLoader message="Opening Brahmastra…"/>;
  if (!session) return <LoginPage><Account session={null}/></LoginPage>;
  return <SignedIn key={session.user.id} session={session}/>;
}

// A preview is only used on Home after the account check. Other routes
// always wait for the current plan, questions and preferences.
const homeKey = 'brahmastra-home-v1';
type HomePreview = {
  owner: string; at: number; timezone: string; plan: LearningPlan;
  overview: PracticeOverview; history: PracticeHistory[];
};
function clearHome() {
  try { sessionStorage.removeItem(homeKey); } catch { /* Storage is optional. */ }
}
function readHome(owner: string): HomePreview | null {
  try {
    const value: HomePreview = JSON.parse(sessionStorage.getItem(homeKey) ?? 'null');
    if (!value || value.owner !== owner || !Number.isFinite(value.at) ||
        Date.now() - value.at > 300_000 || value.at > Date.now() ||
        typeof value.plan?.display_name !== 'string' || !Array.isArray(value.history) ||
        !value.overview?.placed || value.overview.today !== dayIn(value.timezone)) return null;
    return value;
  } catch { return null; }
}
function saveHome(value: HomePreview) {
  const { attempt, placement, placed } = value.overview;
  // An unfinished attempt needs live question and answer counts.
  if (!placed || (attempt && !attempt.finished)) return clearHome();
  try {
    sessionStorage.setItem(homeKey, JSON.stringify({ ...value, overview: {
      ...value.overview,
      placement: placement && { ...placement, items: [], answers: {} },
      attempt: attempt && { ...attempt, items: [], answers: {} },
    }}));
  } catch { clearHome(); }
}

function StartupProblem({detail,retry}:{detail:string;retry:()=>void}) {
  return <main className="onboarding-main"><section className="panel" role="alert"><h1>Unable to load your online account</h1><p>Your saved learning progress is unchanged. Please try connecting again.</p><p className="inline-error">{detail}</p><button className="button primary" onClick={retry}>Try again</button></section></main>;
}

function SignedIn({ session }: { session: Session }) {
  const [admin, setAdmin] = useState<boolean | null>(null);
  usePrivatePage(admin ? 'Content Studio' : null);
  const [error, setError] = useState('');
  const initialJourney = useRef<ReturnType<typeof loadJourney> | null>(null);
  useEffect(() => {
    // Overlap the learner's own plan read with role verification. Only
    // confirmed learners may start practice RPCs or see a preview.
    initialJourney.current = loadJourney(session.user.id);
    void initialJourney.current.catch(() => undefined);
    void checkAdmin().then(setAdmin).catch(failure => setError(message(failure)));
  }, [session.user.id]);
  if (error) return <StartupProblem detail={error} retry={()=>location.reload()}/>;
  if (admin === null) return <StartupLoader message="Checking your account…"/>;
  if (admin) return <LiveDataProvider userId={session.user.id} admin={true}><div className="admin-shell"><header className="admin-topbar"><div className="admin-identity"><span className="brand-logo"><Zap size={23}/></span><span><strong>Brahmastra</strong><small>Administration console</small></span></div><div className="admin-account"><LiveConnection/><span className="admin-role"><ShieldCheck size={15}/> Administrator</span><button className="button outline" onClick={() => void supabase?.auth.signOut({ scope: 'local' })}><LogOut size={16}/><UiText text={"Sign out"}/></button></div></header>
    <main className="admin-main"><Suspense fallback={<p>Opening studio…</p>}><ContentStudio onPublished={() => undefined}/></Suspense></main></div></LiveDataProvider>;
  return <LiveDataProvider userId={session.user.id} admin={false}><Learner session={session} firstPlan={initialJourney.current}/></LiveDataProvider>;
}

// Only react to real visual-viewport contraction while editing. Pinch zoom,
// browser chrome and hardware-keyboard focus must not hide the navigation.
function useMobileKeyboard() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    const mobile = window.matchMedia('(max-width: 800px)');
    if (!viewport) return;
    let baseline = viewport.height;
    let frame = 0;
    const update = () => {
      const active = document.activeElement;
      const editing = active instanceof HTMLElement && (active.isContentEditable ||
        active.matches('textarea:not([readonly]), input:not([readonly]):is([type="text"], [type="email"], [type="number"], [type="search"], [type="tel"], [type="url"], [type="password"], :not([type]))'));
      if (!mobile.matches || Math.abs(viewport.scale - 1) > 0.05) {
        setOpen(false);
        return;
      }
      if (!editing) baseline = viewport.height;
      const keyboard = editing && Math.max(baseline, window.innerHeight) - viewport.height > 120;
      setOpen(keyboard);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const reset = () => { baseline = viewport.height; schedule(); };
    viewport.addEventListener('resize', schedule);
    window.addEventListener('resize', schedule);
    mobile.addEventListener('change', reset);
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', schedule);
      window.removeEventListener('resize', schedule);
      mobile.removeEventListener('change', reset);
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', schedule);
    };
  }, []);
  return open;
}

function Learner({ session, firstPlan }: { session: Session; firstPlan: ReturnType<typeof loadJourney> | null }) {
  const pendingPlan = useRef(firstPlan);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const keyboardOpen = useMobileKeyboard();
  const userId = session.user.id;
  const [section, setSection] = useState<Section>(route);
  const [preview] = useState(() => section === 'home' && !levelPathBuildEnabled ? readHome(userId) : null);
  const [plan, setPlan] = useState<LearningPlan | null>(preview?.plan ?? null);
  const t=(text:string)=>translateUi(plan?.language,text);
  usePrivatePage(t(!plan ? 'Learning preferences' : navigation.find(item => item.id === section)?.label ?? 'Learning preferences'));
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [reminder, setReminder] = useState<Reminder>(initialReminder);
  const [vocabularyState,setVocabularyState]=useState<{scope:VocabularyScope;words:Word[];error?:string}|null>(null);
  const [vocabRetry,setVocabRetry]=useState(0);
  const [overview, setOverview] = useState<PracticeOverview | null>(preview?.overview ?? null);
  const [historyRows, setHistoryRows] = useState<PracticeHistory[]>(preview?.history ?? []);
  const [quizMode, setQuizMode] = useState<QuizMode>('daily');
  const [ready, setReady] = useState(false);
  const [newLevelPath,setNewLevelPath]=useState(false);
  const [levelData,setLevelData]=useState<LevelDashboardData|null>(null);
  const [error, setError] = useState('');
  const [account, setAccount] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState('');
  const [day, setDay] = useState(() => dayIn(initialProfile.timezone));
  const reloadInFlight=useRef<Promise<void>|null>(null);
  const lastReload=useRef(0);
  const answerVersion=useRef(0);
  const answersInFlight=useRef(0);
  const live=useLiveData();
  const consumedLive=useRef({own:0,content:0});
  useLearnerPresence(Boolean(plan));
  const vocabularyLevel:Level|undefined=levelData?(levelData.overview.category==='Master Plus'?'Master':levelData.overview.category):overview?.level==='Complete'?'Master':(overview?.level as Level|undefined)??plan?.start_level;
  const vocabularyScope:VocabularyScope|null=ready&&plan&&vocabularyLevel&&(section==='home'||section==='games')
    ? section==='home'?`spotlight:${vocabularyLevel}`:`games:${vocabularyLevel}`:null;
  const activeVocabulary=vocabularyState?.scope===vocabularyScope?vocabularyState:null;
  const vocabulary=activeVocabulary?.words??[];
  useEffect(()=>{
    if(!vocabularyScope)return;
    let active=true;
    void loadVocabulary(vocabularyScope).then(words=>{if(active)setVocabularyState({scope:vocabularyScope,words});})
      .catch(error=>{if(active)setVocabularyState({scope:vocabularyScope,words:[],error:message(error)});});
    return()=>{active=false;};
  },[vocabularyScope,live.content,vocabRetry]);
  function trackAnswerActivity(delta:1|-1){answersInFlight.current=Math.max(0,answersInFlight.current+delta);}
  function reload(silent=false):Promise<void>{
    // Share simultaneous automatic reloads; explicit actions always get a fresh read
    // after any outstanding request so successful writes cannot be hidden by stale data.
    const previous=reloadInFlight.current;
    if(previous)return previous.then(()=>reload(silent));
    const task=load(silent).finally(()=>{if(reloadInFlight.current===task)reloadInFlight.current=null;});
    reloadInFlight.current=task;return task;
  }
  function refreshIfNeeded(){
    if(answersInFlight.current>0||reloadInFlight.current||Date.now()-lastReload.current<30000)return;
    void reload();
  }
  function applyPracticeAnswer(attemptId:string,questionId:string,feedback:Feedback){
    clearHome();
    answerVersion.current++;
    setOverview(current=>current?.attempt?.id===attemptId&&!current.attempt.finished?{...current,attempt:{...current.attempt,answers:{...current.attempt.answers,[questionId]:feedback}}}:current);
  }
  async function load(silent=false) {
    const version=answerVersion.current;
    if(!silent)setError('');
    try {
      const releaseEnabled=levelPathBuildEnabled?await studyRpc<boolean>('level_path_enabled'):false;
      setNewLevelPath(releaseEnabled);
      const planRequest = pendingPlan.current ?? loadJourney(userId);
      pendingPlan.current = null;
      const progressRequest = planRequest.then(async ({ plan }) => !plan ? null : releaseEnabled ? {kind:'level' as const,data:await getLevelDashboard()} : {kind:'legacy' as const,data:await Promise.all([studyRpc<PracticeOverview>('practice_overview'),studyRpc<PracticeHistory[]>('practice_history')])});
      const [journey, profileResult, reminderResult, progress] = await Promise.all([
        planRequest, supabase!.from('profiles').select('track,goal,timezone').maybeSingle(),
        supabase!.from('reminders').select('enabled,local_time,weekdays,timezone').maybeSingle(), progressRequest,
      ]);
      if (profileResult.error) throw profileResult.error;
      if (reminderResult.error) throw reminderResult.error;
      setPlan(journey.plan);
      setProfile(profileResult.data ?? initialProfile); setReminder(reminderResult.data ?? initialReminder);
      if (journey.plan && progress?.kind==='level') {
        clearHome();setLevelData(progress.data);setOverview(null);setHistoryRows([]);
      } else if (journey.plan && progress?.kind==='legacy') {
        setLevelData(null);
        const [nextOverview,nextHistory] = progress.data;
        if (version === answerVersion.current && !answersInFlight.current && mounted.current) {
          saveHome({ owner: userId, at: Date.now(), timezone: profileResult.data?.timezone ?? initialProfile.timezone,
            plan: journey.plan, overview: nextOverview, history: nextHistory });
        }
        setOverview(current=>{
          if(version!==answerVersion.current&&current?.attempt&&nextOverview.attempt?.id===current.attempt.id&&!nextOverview.attempt.finished){
            return {...nextOverview,attempt:{...nextOverview.attempt,answers:{...current.attempt.answers,...nextOverview.attempt.answers}}};
          }
          return nextOverview;
        }); setHistoryRows(nextHistory);
      } else { if (mounted.current) clearHome(); setOverview(null); setLevelData(null);setHistoryRows([]); }
      setDay(dayIn(profileResult.data?.timezone ?? initialProfile.timezone));lastReload.current=Date.now();
    } catch (failure) { if(!silent)setError(message(failure)); }
    finally { setReady(true); }
  }
  useEffect(() => { void reload(); }, []);
  // Refresh read-only dashboards only. Never remount an active question or an editor.
  useEffect(()=>{
    if(!ready||!plan||(!overview?.placed&&!levelData)||account||!['home','progress','achievements','leaderboard'].includes(section)||answersInFlight.current>0)return;
    if(consumedLive.current.own===live.own&&consumedLive.current.content===live.content)return;
    consumedLive.current={own:live.own,content:live.content};
    void reload(true);
  },[live.own,live.content,section,ready,Boolean(plan),overview?.placed,Boolean(levelData),account]);
  useEffect(() => {
    const onRoute = () => { const next = route(); setSection(next); setMobileMenu(false); if (next === 'quiz') setQuizMode('daily'); if (next === 'progress' || next === 'home') refreshIfNeeded(); if (window.matchMedia('(max-width: 800px)').matches) window.scrollTo(0,0); };
    window.addEventListener('hashchange',onRoute);
    return () => { window.removeEventListener('hashchange',onRoute); };
  }, []);
  useEffect(() => { if (!mobileMenu) return; const close=(event: KeyboardEvent)=>{if(event.key==='Escape'){setMobileMenu(false);document.querySelector<HTMLElement>('[aria-controls="mobile-more-menu"]')?.focus({preventScroll:true});}};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close); },[mobileMenu]);
  function navigate(next: Section) {
    setMobileMenu(false); setSection(next); if (next === 'quiz') setQuizMode('daily'); history.pushState(null,'',next === 'home' ? location.pathname : '#' + next);
    if (next === 'progress' || next === 'home') {if(newLevelPath)void reload(true);else refreshIfNeeded();}
    window.scrollTo(0,0);
  }
  if (!ready && (!preview || section !== 'home')) return <StartupLoader message="Loading your learning plan…"/>;
  if (error) return <StartupProblem detail={error} retry={()=>void reload()}/>;
  if (!plan) return <main className="onboarding-main"><NewSetup userId={userId} email={session.user.email} initial={null}
    timezone={profile.timezone} reminder={reminder} newLevelPath={newLevelPath} saved={async () => { await reload(); navigate('home'); }}/></main>;
  if (!overview&&!levelData) return <StartupLoader message={t('Loading progress…')}/>;
  // Only legacy routes consume this adapter; numbered pages use levelData directly.
  const legacyOverview:PracticeOverview=overview??{placed:true,step:1,level:'Beginner',today:day,last_advanced:null,placement:null,attempt:null};
  const placementKey = `brahmastra-placement-seen-${userId}`;
  const showPlacementResult=ready && legacyOverview.placement?.score != null && !localStorage.getItem(placementKey);
  const levelAvailable=newLevelPath&&Boolean(levelData);
  const visibleNavigation=navigation;
  const current = Math.min(legacyOverview.step,150);
  const inTier = current <= 10 ? current : current <= 30 ? current-10 : current <= 60 ? current-30 : current <= 100 ? current-60 : current-100;
  const tierSize = current <= 10 ? 10 : current <= 30 ? 20 : current <= 60 ? 30 : current <= 100 ? 40 : 50;
  const assignedStart = ({ Beginner: 1, Foundation: 11, Intermediate: 31, Advanced: 61, Master: 101 } as Record<string,number>)[legacyOverview.placement?.result_level ?? 'Beginner'] ?? 1;
  const stepsPassed = Math.max(0, Math.min(151, legacyOverview.step) - assignedStart);
  const assignedSteps = 151 - assignedStart;
  const period = quizMode === 'weekly' ? weekStart(day) : day;
  return <UiLanguageProvider language={plan.language}><div className="shell" data-keyboard-open={keyboardOpen} lang={plan.language==='hi'?'hi':'en'} data-theme={plan.theme ?? 'violet'}>
    <button className="skip-to-content" onClick={()=>document.getElementById('workspace-main')?.focus()}><UiText text={"Skip to content"}/></button>
    <aside className="sidebar"><button className="brand" onClick={() => navigate('home')}><span className="brand-logo"><Zap size={24}/></span><strong>Brahmastra</strong></button>
      <nav className="desktop-nav" aria-label={t("Main navigation")}>{visibleNavigation.map(({id,label,icon:Icon}) => <button key={id} className={section === id ? 'nav-item active' : 'nav-item'} aria-current={section === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={20}/><span>{t(label)}</span></button>)}</nav>
      <nav className="mobile-nav cartoon-navigation" aria-label={t("Mobile navigation")}>{visibleNavigation.filter(item => mobilePrimary.includes(item.id)).map(({id,label}) =>
        <CartoonMobileTab key={id} kind={id} active={!mobileMenu && section===id} current={section===id}
          label={t(label === 'Daily Quiz' ? 'Quiz' : label === 'Current Affairs' ? 'Current' : label)}
          accessibleLabel={t(label)} onSelect={()=>navigate(id)}/>)}
        <CartoonMobileTab kind="more" label={t("More")} active={mobileMenu || !mobilePrimary.includes(section)}
          current={!mobilePrimary.includes(section)} accessibleLabel={t("More sections")} expanded={mobileMenu}
          controls="mobile-more-menu" onSelect={()=>setMobileMenu(value=>!value)}/></nav>
      {mobileMenu && <><button className="mobile-menu-shade" aria-label={t("Close more sections")} onClick={() => setMobileMenu(false)}/>
        <div className="mobile-more" id="mobile-more-menu" role="group" aria-label={t("More sections")}>
          <div className="mobile-more-heading"><strong><UiText text={"Explore more"}/></strong><button onClick={() => setMobileMenu(false)} aria-label={t("Close menu")}><X size={19}/></button></div>
          {visibleNavigation.filter(item => !mobilePrimary.includes(item.id)).map(({id,label,icon:Icon}) =>
            <button key={id} aria-current={section === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={20}/><span>{t(label)}</span><ArrowRight size={16}/></button>)}
        </div></>}
    </aside>
    <main className="workspace" id="workspace-main" tabIndex={-1}><div className="container"><header className="topbar"><div className="top-location"><Target size={18}/><span>{t(navigation.find(item => item.id === section)?.label ?? 'Preferences')}</span></div>
      <button className="mobile-brand" onClick={() => navigate('home')}><span className="brand-logo"><Zap size={19}/></span>Brahmastra</button>
      <div className="learner-live-account"><LiveConnection/><button className="account-avatar" onClick={() => setAccount(true)} aria-label={t("Your account")}>{session.user.email?.charAt(0).toUpperCase() ?? 'U'}</button></div></header>
      <Suspense fallback={<div className="panel" role="status"><p><UiText text={"Opening your learning activity…"}/></p></div>}>
      {!ready && <small role="status">{t('Loading progress…')}</small>}
      {section === 'home' && (levelAvailable&&levelData?<LevelHome plan={plan} data={levelData} vocabulary={vocabulary} navigate={navigate}/>:<LearnerDashboard plan={plan} overview={legacyOverview} history={historyRows} inTier={inTier} tierSize={tierSize} stepsPassed={stepsPassed} assignedSteps={assignedSteps} vocabulary={vocabulary} navigate={navigate}/>)}
      {section === 'practice' && (levelAvailable?<LevelPathPractice key={userId} language={plan.language} onProgress={()=>void reload(true)}/>:!legacyOverview.placed?<Practice overview={legacyOverview} reload={reload} onAnswerActivity={trackAnswerActivity} placement/>:
       showPlacementResult?<section className="panel study-focus"><h1><UiText text={"Your level check"}/></h1><p>{legacyOverview.placement?.score}/10 {t('correct')}</p><p>{t('Starting at')} {t(legacyOverview.placement?.result_level ?? '')} {t('step')} 1.</p><button className="button primary" onClick={()=>{localStorage.setItem(placementKey,'1');navigate('home');void reload();}}><UiText text={"Continue to Home"}/> <ArrowRight size={17}/></button></section>:
       legacyOverview.step>150?<MasterHub key={userId} onMistakes={()=>navigate('revision')} onProgress={()=>navigate('progress')}/>:<Practice key={legacyOverview.attempt?.id ?? 'new'} overview={legacyOverview} reload={reload} onAnswer={applyPracticeAnswer} onAnswerActivity={trackAnswerActivity}/> )}
      {section === 'math' && <MathLab key={userId} userId={userId} timezone={profile.timezone}/>}
      {section === 'current-affairs' && <CurrentAffairs onSettings={() => navigate('setup')}/>}
      {section === 'progress' && (levelAvailable&&levelData?<LevelProgress plan={plan} data={levelData} navigate={navigate} openWeekly={()=>{navigate('quiz');setQuizMode('weekly');}}/>:<ProgressPage plan={plan} overview={legacyOverview} history={historyRows} assignedStart={assignedStart} navigate={navigate} openWeekly={()=>{navigate('quiz');setQuizMode('weekly');}}/>)}
      {section === 'quiz' && <QuizView key={quizMode+period} period={period} mode={quizMode} changeMode={setQuizMode} profile={profile} userId={userId} ready onFinish={() => void reload()} onSettings={() => navigate('setup')}/>}
      {section === 'knowledge' && <DailyKnowledge/>}
      {section === 'words' && <WordCourse/>}
      {section === 'writing' && <WritingPractice userId={userId}/>}
      {section === 'revision' && <MistakeCenter levelPath={levelAvailable}/>}
      {section === 'achievements' && <Achievements levelPath={levelAvailable}/>}
      {section === 'games' && (activeVocabulary&&!activeVocabulary.error?<Games plan={{...plan,start_level:vocabularyLevel??plan.start_level}} words={vocabulary}/>:<section className="panel" role="status"><p><UiText text={activeVocabulary?.error?'Vocabulary unavailable':'Loading vocabulary…'}/></p>{activeVocabulary?.error&&<button className="button outline" onClick={()=>{setVocabularyState(null);setVocabRetry(n=>n+1);}}><UiText text="Try again"/></button>}</section>)}
      {section === 'leaderboard' && <Leaderboard levelPath={levelAvailable} opted={plan.leaderboard} settings={() => navigate('setup')}/>}
      {section === 'setup' && <NewSetup userId={userId} email={session.user.email} initial={plan} timezone={profile.timezone} reminder={reminder} newLevelPath={newLevelPath}
        back={() => navigate('settings')} saved={async () => { await reload(); navigate('settings'); setNotice('Preferences saved for future assignments.'); }}/>}
      {section === 'offline' && <OfflinePage key={userId} owner={userId} allowDownload levelPath={levelAvailable} onBack={()=>navigate('home')}/>}
      {section === 'settings' && <Settings userId={userId} email={session.user.email} profile={profile} reminder={reminder} refresh={reload}
        notify={setNotice} install={() => undefined} installed account={() => setAccount(true)} placement={() => navigate('setup')} offline={() => navigate('offline')}/>}
      </Suspense>
      <footer className="footer">Brahmastra Learning Studio · <button className="text-button" onClick={refreshApp}>{plan.language === 'hi' ? 'ऐप रीफ़्रेश करें' : 'Refresh app'}</button></footer></div></main>
      {notice && <div className="toast" role="status"><span>{t(notice)}</span><button onClick={() => setNotice('')}><UiText text={"Close"}/></button></div>}
      {account && <AccountDialog session={session} onClose={() => setAccount(false)}/>}
  </div></UiLanguageProvider>;
}

export function AccountDialog({ session, onClose }: { session: Session; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={dialogRef} className="modal" aria-label="Account" onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="modal-heading"><h2><UiText text={"Account"}/></h2><button className="button outline compact" onClick={() => dialogRef.current?.close()}><UiText text={"Close"}/></button></div>
    <Account session={session}/>
  </dialog>;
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
  if (session) return <div className="form-stack"><p><UiText text={"Signed in as"}/> {session.user.email}</p><button className="button outline" disabled={pending} onClick={async () => {
    setPending(true); forgetOfflineOwner(); await disableDevicePush().catch(() => undefined); await supabase?.auth.signOut({ scope:'local' }); setPending(false);
  }}><UiText text={"Sign out"}/></button></div>;
  return <form className="form-stack auth-form" onSubmit={submit} aria-busy={pending}><p>{<UiText text={sent ? 'Check your email and enter the verification code.' : 'Use the same email on all your devices.'}/>}</p>
    {!sent ? <label><UiText text={"Email"}/><input required type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value.trim())}/></label>
      : <label><UiText text={"Verification code"}/><input required inputMode="numeric" autoComplete="one-time-code" placeholder="Enter your code" value={token} onChange={event => setToken(event.target.value.trim())}/></label>}
    {error && <p role="alert" className="inline-error">{error}</p>}<button className="button primary auth-submit" disabled={pending}><UiText text={pending ? 'Please wait…' : sent ? 'Verify' : 'Send sign-in email'}/>{!pending&&<ArrowRight size={18} aria-hidden="true"/>}</button></form>;
}
