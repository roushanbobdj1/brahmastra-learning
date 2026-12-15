import { UiText } from './learnerLanguage';
import { ArrowRight, BookOpen, CalendarDays, Check, CloudDownload, Flame, Gamepad2, Lightbulb, Mountain, PenLine, Sparkles, Star, Target, TrendingUp, Trophy, RotateCcw, Medal } from 'lucide-react';
import { addDays, streakDays } from './api';
import type { PracticeOverview } from './Practice';
import type { LearningPlan } from './types';
import './dashboard.css';
import './dashboard-engagement.css';
import { DailyMissions, DashboardWord } from './DashboardMissions';
import type { Word } from './journey';

export type PracticeHistory = { id?: string; day: string; step: number; score: number | null; total: number; passed: boolean | null; attempt: number };

const shortcuts = [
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
  const { today, step, attempt, level, last_advanced } = overview;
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
  const questions = attempt && !attempt.finished ? attempt.items.length : 10;
  const answered = attempt && !attempt.finished ? Object.keys(attempt.answers).length : 0;
  const progressPercent = Math.round(stepsPassed / assignedSteps * 100);
  const name = plan.display_name.trim().split(/\s+/)[0] || 'Learner';
  const practiceLabel = finishedToday ? 'Review today’s practice'
    : attempt?.finished ? (attempt.passed?'Continue practice':'Retry practice') : attempt ? 'Resume practice' : 'Start practice';

  return <div className="learning-dashboard">
    <header className="learning-welcome">
      <time dateTime={today}><CalendarDays size={16} aria-hidden="true"/>{dateFormat.format(studyDate(today))}</time>
      <h1><UiText text={"Hi,"}/> {name}!</h1>
    </header>

    <div className="learning-feature">
      <section className="learning-hero" aria-labelledby="learning-goal">
        <div className="learning-hero-copy">
          <span className="learning-goal-label"><Target size={15} aria-hidden="true"/>{<UiText text={complete ? 'Practice path' : 'Today’s goal'}/>}</span>
          <h2 id="learning-goal">{<UiText text={complete ? 'You did it!' : finishedToday ? 'Goal complete!' : 'Ready to practise?'}/>}</h2>
          <p>{complete ? <UiText text="You’ve completed your assigned practice path. Your certificate, daily Master practice and advanced challenges are waiting."/>
            : finishedToday ? <UiText text="You completed today’s step goal. Your next one opens on your next study day."/>
            : attempt?.started_on && attempt.started_on < today && !attempt.finished
              ? <><UiText text={"Resume your saved practice. Your learning day stays here until you pass."}/>{answered > 0 && <> {answered} <UiText text="answered so far."/></>}</>
              : <>{questions} <UiText text="questions in your next step."/>{answered > 0 && <> {answered} <UiText text="answered so far."/></>} {pace?.next_mastery&&(!attempt||attempt.finished)&&<UiText text="A level mastery check is next."/>}</>}</p>
          {!complete&&!finishedToday&&<div className="learning-practice-meta"><span>{<UiText text={attempt&&!attempt.finished?`${attempt.items.filter(item=>item.language==='en').length} English · ${attempt.items.filter(item=>item.language==='hi').length} Hindi`:plan.language==='both'?`${Math.floor(questions/2)} English · ${Math.ceil(questions/2)} Hindi`:plan.language==='hi'?'Hindi practice':'English practice'}/>}</span><span><UiText text={"Mixed exercises · Learning notes · 80% to pass"}/></span></div>}
          {pace&&!complete&&<div className="learning-practice-meta"><span><strong>{pace.passed_today}/{pace.daily_steps} <UiText text="steps passed today"/></strong> · {pace.minutes} <UiText text="min plan"/></span><progress aria-label="Daily practice steps passed" value={Math.min(pace.passed_today,pace.daily_steps)} max={pace.daily_steps}/><span>~{pace.estimated_days} <UiText text="study days left at your selected pace, if you pass every step."/></span></div>}
          <button className="button learning-start" onClick={() => navigate('practice')}>
            {<UiText text={complete ? 'Open Master Hub' : practiceLabel}/>}<ArrowRight size={18} aria-hidden="true"/>
          </button>
        </div>
        <div className="learning-art" aria-hidden="true">
          <div className="learning-art-orbit"/>
          <Sparkles className="learning-art-spark" size={34}/>
          <Star className="learning-art-star" size={29} fill="currentColor"/>
          <div className="learning-art-tile">अ</div>
          <div className="book-mascot">
            <span className="book-spine"/>
            <span className="learning-book-mark">Aa</span>
            <span className="book-face"><i className="book-eye"/><i className="book-eye"/><i className="book-smile"/></span>
          </div>
        </div>
      </section>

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
