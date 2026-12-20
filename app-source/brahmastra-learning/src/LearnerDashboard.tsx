import { LoginInstall } from './LoginInstall';
import { UiText } from './learnerLanguage';
import { ArrowRight, BookOpen, CalendarDays, Check, CloudDownload, Flame, Gamepad2, Lightbulb, Mountain, PenLine, Target, TrendingUp, Trophy, RotateCcw, Medal, Calculator } from 'lucide-react';
import { addDays, streakDays } from './api';
import type { PracticeOverview } from './Practice';
import type { LearningPlan } from './types';
import './dashboard.css';
import './dashboard-engagement.css';
import { DailyMissions, DashboardWord } from './DashboardMissions';
import { TodayGoalCard } from './TodayGoalCard';
import type { Word } from './journey';

export type PracticeHistory = { id?: string; day: string; step: number; score: number | null; total: number; passed: boolean | null; attempt: number };

const shortcuts = [
  { id: 'math', label: 'Math Speed Lab', detail: 'Build calculation speed with games', icon: Calculator },
  { id: 'words', label: 'Daily Words', detail: 'Grow your vocabulary', icon: BookOpen },
  { id: 'knowledge', label: 'GK & Skills', detail: 'Explore today’s edition', icon: Lightbulb },
  { id: 'writing', label: 'Application Writing', detail: 'Learn formats and take writing tests', icon: PenLine },
  { id: 'revision', label: 'Mistake Center', detail: 'Learn from your wrong answers', icon: RotateCcw },
  { id: 'achievements', label: 'Achievements', detail: 'Collect your learning badges', icon: Medal },
  { id: 'games', label: 'Games', detail: 'Play and practise', icon: Gamepad2 },
  { id: 'offline', label: 'Offline & Downloads', detail: 'Learn without internet', icon: CloudDownload },
  { id: 'leaderboard', label: 'Study leaderboard', detail: 'Study activity & streaks', icon: Trophy },
] as const;

const studyDate = (day: string) => new Date(day + 'T00:00:00Z');
const dateLabel = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const weekdayLabel = new Intl.DateTimeFormat('en', { weekday: 'narrow', timeZone: 'UTC' });

export function LearnerDashboard({ plan, overview, history, inTier, tierSize, stepsPassed, assignedSteps, vocabulary, navigate }: {
  plan: LearningPlan;
  overview: PracticeOverview;
  history: PracticeHistory[];
  inTier: number;
  tierSize: number;
  stepsPassed: number;
  assignedSteps: number;
  vocabulary: Word[];
  navigate: (section: 'practice' | 'progress' | 'quiz' | 'current-affairs' | typeof shortcuts[number]['id']) => void;
}) {
  const { today, step, level, last_advanced } = overview;
  const dateFormat=plan.language==='hi'?new Intl.DateTimeFormat('hi-IN',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'}):dateLabel;
  const weekdayFormat=plan.language==='hi'?new Intl.DateTimeFormat('hi-IN',{weekday:'short',timeZone:'UTC'}):weekdayLabel;
  const complete = step > 150;
  const pace=overview.pace;
  const finishedToday = pace ? pace.remaining_steps===0 : last_advanced !== null && last_advanced >= today;
  const passedDays = new Set(history.filter(row => row.passed).map(row => row.day));
  const streak = streakDays(passedDays, today);
  const oldestStreakDay = addDays(today, passedDays.has(today) ? 1 - streak : -streak);
  // The history RPC returns the latest 100 attempts. A streak touching that boundary can be longer.
  const streakMayBeLonger = streak > 0 && history.length === 100 && history.at(-1)?.day === oldestStreakDay;
  const streakValue = `${streak}${streakMayBeLonger ? '+' : ''}`;
  const recentDays = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));
  const latestScore = history.find(row => row.score !== null);
  const progressPercent = Math.round(stepsPassed / assignedSteps * 100);
  const name = plan.display_name.trim().split(/\s+/)[0] || 'Learner';

  return <div className="learning-dashboard">
    <header className="learning-welcome">
      <time dateTime={today}><CalendarDays size={16} aria-hidden="true"/>{dateFormat.format(studyDate(today))}</time>
      <h1><UiText text={"Hi,"}/> {name}!</h1>
        <LoginInstall dashboard hindi={plan.language === 'hi'} />
    </header>

    <div className="learning-feature">
      <TodayGoalCard overview={overview} plan={plan} stepsPassed={stepsPassed} assignedSteps={assignedSteps} onPractice={()=>navigate('practice')}/>

      <section className="learning-streak" aria-labelledby="learning-streak-title">
        <div className="learning-streak-header">
          <h2 id="learning-streak-title"><UiText text={"Practice streak"}/></h2>
          <span className="learning-flame" aria-hidden="true"><Flame fill="currentColor" size={28}/></span>
        </div>
        <div className="learning-streak-value"><strong>{streakValue}</strong> {<UiText text={streak === 1 ? 'day' : 'days'}/>}</div>
        <p>{<UiText text={passedDays.has(today) ? 'You added a day today!' : streak ? 'Pass a step today to keep it going.' : 'Pass a step to start your streak.'}/>}</p>
        <ul className="learning-streak-days" aria-label="Last seven study days">
          {recentDays.map(day => {
            const passed = passedDays.has(day);
            return <li key={day} data-passed={passed} data-today={day === today}>
              <span className="learning-day-label" aria-hidden="true">{weekdayFormat.format(studyDate(day))}</span>
              <span className="learning-day-mark" aria-hidden="true">{passed ? <Check size={14} strokeWidth={3}/> : <i/>}</span>
              <span className="learning-sr-only">{dateFormat.format(studyDate(day))}, {passed ? 'step passed' : 'no step passed'}{day === today ? ', today' : ''}</span>
            </li>;
          })}
        </ul>
      </section>
    </div>

    <DailyMissions today={today} practiceDone={complete || finishedToday} navigate={navigate}/>

    <section className="learning-section" aria-labelledby="learning-progress">
      <div className="learning-section-heading">
        <h2 id="learning-progress"><UiText text={"Your progress"}/></h2>
        <button className="text-button" onClick={() => navigate('progress')}><UiText text={"View progress"}/> <ArrowRight size={16} aria-hidden="true"/></button>
      </div>
      <div className="learning-metrics">
        <article className="learning-metric">
          <span className="learning-metric-icon learning-lilac"><Mountain size={22} aria-hidden="true"/></span>
          <h3><UiText text={"Current level"}/></h3>
          <strong>{<UiText text={complete ? 'Master' : level}/>}</strong>
          <p>{<UiText text={complete ? 'All assigned steps complete' : `Path step ${overview.learning_day ?? stepsPassed + 1} · Step ${inTier} of ${tierSize}`}/>}</p>
        </article>
        <article className="learning-metric">
          <span className="learning-metric-icon learning-mint"><TrendingUp size={22} aria-hidden="true"/></span>
          <h3><UiText text={"Steps passed"}/></h3>
          <strong>{stepsPassed}<small> / {assignedSteps}</small></strong>
          <progress aria-label="Assigned steps passed" value={stepsPassed} max={assignedSteps}/>
          <p>{progressPercent}% <UiText text="of your practice path"/></p>
        </article>
        <article className="learning-metric">
          <span className="learning-metric-icon learning-peach"><Target size={22} aria-hidden="true"/></span>
          <h3><UiText text={"Latest score"}/></h3>
          <strong>{latestScore ? <>{latestScore.score}<small> / {latestScore.total}</small></> : '—'}</strong>
          <p>{<UiText text={latestScore ? (latestScore.passed ? 'Step passed' : 'Practice attempt scored') : 'Finish a practice to see your score'}/>}</p>
        </article>
      </div>
    </section>

    <DashboardWord vocabulary={vocabulary} today={today} onWords={()=>navigate('words')}/>

    <section className="learning-section" aria-labelledby="learning-explore">
      <h2 id="learning-explore"><UiText text={"Explore"}/></h2>
      <div className="learning-shortcuts">
        {shortcuts.map(({ id, label, detail, icon: Icon }) =>
          <button className="learning-shortcut" key={id} onClick={() => navigate(id)}>
            <span className="learning-shortcut-icon"><Icon size={23} aria-hidden="true"/></span>
            <span><strong>{<UiText text={label}/>}</strong><small>{<UiText text={detail}/>}</small></span>
            <ArrowRight className="learning-shortcut-arrow" size={17} aria-hidden="true"/>
          </button>
        )}
      </div>
    </section>
  </div>;
}
