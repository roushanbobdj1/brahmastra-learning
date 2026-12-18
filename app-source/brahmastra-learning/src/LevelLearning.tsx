import { UiText, useUiText } from './learnerLanguage';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CloudDownload,
  Flame,
  Gamepad2,
  Lightbulb,
  Mountain,
  PenLine,
  Target,
  TrendingUp,
  Trophy,
  RotateCcw,
  Medal,
  Calculator,
  ChevronDown,
  ClipboardCheck,
  LockKeyhole,
  RefreshCw,
  Sparkles,
  Star,
  Clock3,
} from 'lucide-react';
import { addDays } from './api';
import type { LearningPlan } from './types';
import './dashboard.css';
import './dashboard-engagement.css';
import { DailyMissions, DashboardWord } from './DashboardMissions';
import type { Word } from './journey';
import { GoalMascot } from './TodayGoalCard';
import { Module, useProgressActivity } from './ProgressPage';
import { useEffect, useState } from 'react';
import { getLevelStudyTime, type LevelDashboardData, type LevelStudyTime } from './levelPath';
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

type Destination = 'practice' | 'progress' | 'quiz' | 'current-affairs' | (typeof shortcuts)[number]['id'];
type ScreenProps = { plan: LearningPlan; data: LevelDashboardData; navigate: (section: Destination) => void };

function LevelGoal({
  plan,
  data,
  onPractice,
}: {
  plan: LearningPlan;
  data: LevelDashboardData;
  onPractice: () => void;
}) {
  const t = useUiText();
  const [time, setTime] = useState<LevelStudyTime | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setError(false);
    getLevelStudyTime()
      .then((v) => {
        if (active) setTime(v);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [data.today, data.passedToday, data.answeredToday]);
  const o = data.overview;
  const active = o.attempt && !o.attempt.finished ? o.attempt : null;
  const minutes = Math.floor((time?.secondsToday ?? 0) / 60);
  const done = !!time && minutes >= plan.minutes;
  return (
    <section className="goal-card" data-goal-state={done ? 'done' : 'active'} aria-labelledby="learning-goal">
      <div className="goal-head">
        <span className="goal-label">
          <Target size={15} />
          <UiText text="Today’s goal" />
        </span>
        <span className="goal-chip">
          <Clock3 size={14} />
          {plan.minutes} <UiText text="min plan" />
        </span>
      </div>
      <div className="goal-main">
        <div className="goal-copy">
          <h2 id="learning-goal">
            <UiText
              text={done ? 'Goal complete!' : o.assessment === 'mastery' ? 'Mastery check' : 'Ready to practise?'}
            />
          </h2>
          <div className="goal-subtitle">
            {active ? (
              <>
                <strong>
                  {Object.keys(active.answers).length}/{active.items.length}
                </strong>{' '}
                <UiText text="questions answered" />
              </>
            ) : (
              <>
                <strong>{o.attemptSize ?? 20}</strong> <UiText text="questions · 80% to pass" />
              </>
            )}
          </div>
        </div>
        <GoalMascot celebrate={done} />
      </div>
      <div className="goal-progress">
        {time ? (
          <>
            <div className="goal-progress-label">
              <strong>
                {minutes}/{plan.minutes} <UiText text="minutes" />
              </strong>
              <span>
                {Math.max(0, plan.target_days - time.passedDays)} <UiText text="goal days remaining" />
              </span>
            </div>
            <progress
              aria-label={t("Daily active study minutes")}
              max={plan.minutes}
              value={Math.min(minutes, plan.minutes)}
            />
          </>
        ) : (
          <span role="status"><UiText text={error ? 'Study time unavailable. Reopen Home to retry.' : 'Loading study time…'} /></span>
        )}
      </div>
      <button className="button goal-action" onClick={onPractice}>
        <UiText
          text={
            active ? 'Resume practice' : o.attempt?.finished && !o.attempt.passed ? 'Retry practice' : 'Start practice'
          }
        />
        <ArrowRight size={18} />
      </button>
    </section>
  );
}

export function LevelHome({ plan, data, navigate, vocabulary }: ScreenProps & { vocabulary: Word[] }) {
  const t = useUiText();
  const { today, history, streak, overview: o } = data;
  const passedDays = new Set(history.filter((row) => row.passed).map((row) => row.day));
  const position = Math.min(500, Math.max(0, o.level - 1));
  const dateFormat =
    plan.language === 'hi'
      ? new Intl.DateTimeFormat('hi-IN', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
      : dateLabel;
  const weekdayFormat =
    plan.language === 'hi' ? new Intl.DateTimeFormat('hi-IN', { weekday: 'short', timeZone: 'UTC' }) : weekdayLabel;
  const recentDays = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));
  const latestScore = history.find((row) => row.score !== null);
  const name = plan.display_name.trim().split(/\s+/)[0] || 'Learner';
  return (
    <div className="learning-dashboard">
      <header className="learning-welcome">
        <time dateTime={today}>
          <CalendarDays size={16} aria-hidden="true" />
          {dateFormat.format(studyDate(today))}
        </time>
        <h1>
          <UiText text={'Hi,'} /> {name}!
        </h1>
      </header>

      <div className="learning-feature">
        <LevelGoal data={data} plan={plan} onPractice={() => navigate('practice')} />

        <section className="learning-streak" aria-labelledby="learning-streak-title">
          <div className="learning-streak-header">
            <h2 id="learning-streak-title">
              <UiText text={'Practice streak'} />
            </h2>
            <span className="learning-flame" aria-hidden="true">
              <Flame fill="currentColor" size={28} />
            </span>
          </div>
          <div className="learning-streak-value">
            <strong>{streak}</strong> {<UiText text={streak === 1 ? 'day' : 'days'} />}
          </div>
          <p>
            {
              <UiText
                text={
                  passedDays.has(today)
                    ? 'You added a day today!'
                    : streak
                      ? 'Pass a level today to keep it going.'
                      : 'Pass a level to start your streak.'
                }
              />
            }
          </p>
          <ul className="learning-streak-days" aria-label={t("Last seven study days")}>
            {recentDays.map((day) => {
              const passed = passedDays.has(day);
              return (
                <li key={day} data-passed={passed} data-today={day === today}>
                  <span className="learning-day-label" aria-hidden="true">
                    {weekdayFormat.format(studyDate(day))}
                  </span>
                  <span className="learning-day-mark" aria-hidden="true">
                    {passed ? <Check size={14} strokeWidth={3} /> : <i />}
                  </span>
                  <span className="learning-sr-only">
                    {dateFormat.format(studyDate(day))}, {t(passed ? 'Level passed' : 'No passed level')}
                    {day === today ? ', ' + t('Today') : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <DailyMissions today={today} practiceDone={data.passedToday > 0} navigate={navigate} />

      <section className="learning-section" aria-labelledby="learning-progress">
        <div className="learning-section-heading">
          <h2 id="learning-progress">
            <UiText text={'Your progress'} />
          </h2>
          <button className="text-button" onClick={() => navigate('progress')}>
            <UiText text={'View progress'} /> <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="learning-metrics">
          <article className="learning-metric">
            <span className="learning-metric-icon learning-lilac">
              <Mountain size={22} aria-hidden="true" />
            </span>
            <h3>
              <UiText text={'Current level'} />
            </h3>
            <strong>
              <UiText text={o.category} />
            </strong>
            <p>
              <UiText text="Level" /> {o.level} · {data.passedToday} <UiText text="levels passed today" />
            </p>
          </article>
          <article className="learning-metric">
            <span className="learning-metric-icon learning-mint">
              <TrendingUp size={22} aria-hidden="true" />
            </span>
            <h3>
              <UiText text="Your learning progress" />
            </h3>
            <strong>
              {position}
              <small> / 500</small>
            </strong>
            <progress aria-label={t("Curriculum progress")} value={position} max={500} />
            <p>
              {o.stats.passed} <UiText text="levels passed" /> · <UiText text="Accuracy" />{' '}
              {o.stats.accuracy == null ? '—' : o.stats.accuracy + '%'}
            </p>
          </article>
          <article className="learning-metric">
            <span className="learning-metric-icon learning-peach">
              <Target size={22} aria-hidden="true" />
            </span>
            <h3>
              <UiText text={'Latest score'} />
            </h3>
            <strong>
              {latestScore ? (
                <>
                  {latestScore.score}
                  <small> / {latestScore.total}</small>
                </>
              ) : (
                '—'
              )}
            </strong>
            <p>
              {data.answeredToday} <UiText text="answers in today’s attempts" />
            </p>
          </article>
        </div>
      </section>

      {plan.language === 'both' ? (
        <DashboardWord vocabulary={vocabulary} today={today} onWords={() => navigate('words')} />
      ) : vocabulary[0] ? (
        <section className="panel" aria-labelledby="level-word-spotlight">
          <h2 id="level-word-spotlight"><BookOpen size={18} /> <UiText text="Word spotlight" /></h2>
          <p lang={plan.language}><strong>{plan.language === 'hi' ? vocabulary[0].hi : vocabulary[0].en}</strong></p>
          <button className="button outline" onClick={() => navigate('words')}><UiText text="Daily Words" /></button>
        </section>
      ) : null}

      <section className="learning-section" aria-labelledby="learning-explore">
        <h2 id="learning-explore">
          <UiText text={'Explore'} />
        </h2>
        <div className="learning-shortcuts">
          {shortcuts.map(({ id, label, detail, icon: Icon }) => (
            <button className="learning-shortcut" key={id} onClick={() => navigate(id)}>
              <span className="learning-shortcut-icon">
                <Icon size={23} aria-hidden="true" />
              </span>
              <span>
                <strong>{<UiText text={label} />}</strong>
                <small>{<UiText text={detail} />}</small>
              </span>
              <ArrowRight className="learning-shortcut-arrow" size={17} aria-hidden="true" />
            </button>
          ))}
        </div>
        <small>
          <UiText text="Goal days decrease only on days with a passed level. Minutes measure active online study; offline time is not counted." />
        </small>
        {o.ownerDraftRelease && (
          <small>
            <UiText text="Owner draft edition · independent content review pending" />
          </small>
        )}
      </section>
    </div>
  );
}

const tiers = [
  { name: 'Beginner', start: 1, end: 100, icon: '✦', tone: 'peach' },
  { name: 'Foundation', start: 101, end: 200, icon: '✿', tone: 'mint' },
  { name: 'Intermediate', start: 201, end: 300, icon: '◆', tone: 'sky' },
  { name: 'Advanced', start: 301, end: 400, icon: '✺', tone: 'lilac' },
  { name: 'Master', start: 401, end: 500, icon: '★', tone: 'gold' },
] as const;
const number = (value: number | undefined) => (value === undefined ? '—' : value.toLocaleString());
export function LevelProgress({ plan, data, navigate, openWeekly }: ScreenProps & { openWeekly: () => void }) {
  const t = useUiText();
  const { today, history, streak, overview: o } = data;
  const { extra, refreshActivity } = useProgressActivity(o.level);
  const assignedTotal = 500;
  const passed = Math.min(500, Math.max(0, o.level - 1));
  const percent = passed / 5;
  const streakLabel = String(streak);
  const passedDays = new Set(history.filter((row) => row.passed).map((row) => row.day));
  const latest = history.find((row) => row.score !== null);
  const calendar = Array.from({ length: 28 }, (_, index) => addDays(today, index - 27));
  const locale = plan.language === 'hi' ? 'hi-IN' : 'en';
  const formatDay = (day: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(studyDate(day));
  const formatWeekday = (day: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(studyDate(day));
  const firstName = plan.display_name.trim().split(/\s+/)[0] || 'Learner';

  return (
    <div className="progress-world">
      <header className="progress-world-hero">
        <div className="progress-world-copy">
          <span className="eyebrow">
            <Sparkles size={16} aria-hidden="true" /> <UiText text={'Your learning journey'} />
          </span>
          <h1>
            <UiText text={'Look how far you’ve come,'} /> {firstName}!
          </h1>
          <p>
            <UiText text={o.category} /> · <UiText text="Level" /> {o.level} · <UiText text="Accuracy" />{' '}
            {o.stats.accuracy == null ? '—' : o.stats.accuracy + '%'}
          </p>
          <p>
            <UiText text="Levels passed in the new system" /> {o.stats.passed}
          </p>
          <div className="progress-hero-meter">
            <span>
              <strong>{passed}</strong> / 500{' '}
              <UiText text="levels before your current level (including migrated progress)" />
            </span>
            <strong>{percent}%</strong>
          </div>
          <div
            className="progress-hero-track"
            role="progressbar"
            aria-label={t("Curriculum progress")}
            aria-valuenow={passed}
            aria-valuemin={0}
            aria-valuemax={assignedTotal}
          >
            <i style={{ width: `${percent}%` }} />
          </div>
          <button className="progress-hero-action" onClick={() => navigate('practice')}>
            {<UiText text={o.attempt && !o.attempt.finished ? 'Resume practice' : 'Continue practice'} />}{' '}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="progress-world-art" aria-hidden="true">
          <span className="progress-spark progress-spark-one">✦</span>
          <span className="progress-spark progress-spark-two">✿</span>
          <div className="progress-mascot-halo" />
          <div className="progress-mascot-book">
            <span className="progress-mascot-spine" />
            <span className="progress-mascot-eye" />
            <span className="progress-mascot-eye" />
            <span className="progress-mascot-smile" />
          </div>
          <div className="progress-mascot-star">
            <Star size={31} fill="currentColor" />
          </div>
        </div>
      </header>

      <section className="progress-snapshot" aria-label={t("Practice at a glance")}>
        <div>
          <span className="progress-snapshot-icon">
            <Trophy size={22} />
          </span>
          <small>
            <UiText text="Current level" />
          </small>
          <strong>
            <UiText text={o.category} />
          </strong>
          <span>
            <UiText text="Level" /> {o.level}
          </span>
        </div>
        <div>
          <span className="progress-snapshot-icon">
            <Flame size={22} />
          </span>
          <small>
            <UiText text={'Practice streak'} />
          </small>
          <strong>
            {streakLabel} <em>{<UiText text={streak === 1 ? 'day' : 'days'} />}</em>
          </strong>
          <span>{<UiText text={passedDays.has(today) ? 'Today counts!' : 'Pass today’s level to grow it'} />}</span>
        </div>
        <div>
          <span className="progress-snapshot-icon">
            <Target size={22} />
          </span>
          <small>
            <UiText text={'Latest practice'} />
          </small>
          <strong>{latest ? `${latest.score}/${latest.total}` : '—'}</strong>
          <span>
            {
              <UiText
                text={latest ? (latest.passed ? 'Level passed' : 'Ready for a retry') : 'Your first score is waiting'}
              />
            }
          </span>
        </div>
        <div>
          <span className="progress-snapshot-icon">
            <Gamepad2 size={22} />
          </span>
          <small>
            <UiText text={'Games played'} />
          </small>
          <strong>{number(extra?.games)}</strong>
          <span>
            <UiText text={'Fun counts as practice'} />
          </span>
        </div>
      </section>

      <section className="progress-section" aria-labelledby="path-title">
        <div className="progress-section-heading">
          <div>
            <span className="eyebrow">
              <UiText text={'The big adventure'} />
            </span>
            <h2 id="path-title">
              <UiText text={'Your level journey'} />
            </h2>
          </div>
          <span>
            {passed} / {assignedTotal} <UiText text="levels" />
          </span>
        </div>
        <div className="progress-levels">
          {tiers.map((tier) => {
            const start = tier.start;
            const total = Math.max(0, tier.end - start + 1);
            const done = Math.max(0, Math.min(o.level - start, total));
            const locked = o.level < start;
            return (
              <article className={`progress-level progress-level-${tier.tone}`} key={tier.name}>
                <span className="progress-level-icon" aria-hidden="true">
                  {locked ? <LockKeyhole size={22} /> : tier.icon}
                </span>
                <div className="progress-level-content">
                  <div className="progress-level-title">
                    <h3>{<UiText text={tier.name} />}</h3>
                    <strong>{<UiText text={`${done}/${total}`} />}</strong>
                  </div>
                  <p>
                    {
                      <UiText
                        text={
                          locked
                            ? 'Unlocks after the previous level.'
                            : done === total
                              ? 'Level complete! Amazing work.'
                              : o.level >= start && o.level <= tier.end
                                ? 'You’re growing here now.'
                                : 'Keep your momentum going.'
                        }
                      />
                    }
                  </p>
                  {
                    <div
                      className="progress-level-meter"
                      role="progressbar"
                      aria-label={`${t(tier.name)} · ${t("levels completed")}`}
                      aria-valuenow={done}
                      aria-valuemin={0}
                      aria-valuemax={total}
                    >
                      <i style={{ width: `${Math.round((done / total) * 100)}%` }} />
                    </div>
                  }
                </div>
                <span className="progress-level-status" aria-hidden="true">
                  {done === total ? <Check size={18} /> : locked ? <LockKeyhole size={17} /> : <Sparkles size={18} />}
                </span>
              </article>
            );
          })}
        </div>
      </section>

      <section className="progress-section" aria-labelledby="all-title">
        <div className="progress-section-heading">
          <div>
            <span className="eyebrow"><UiText text="Every effort adds up" /></span>
            <h2 id="all-title"><UiText text="Across Brahmastra" /></h2>
          </div>
          <button className="progress-refresh" onClick={refreshActivity}>
            <RefreshCw size={16} /> <UiText text={'Refresh'} />
          </button>
        </div>
        {!extra && (
          <p className="progress-data-note" role="status">
            <UiText text={'Syncing your saved activity…'} />
          </p>
        )}
        {extra?.unavailable && (
          <p className="progress-data-note" role="status">
            <UiText text={'Some activity could not load. Use Refresh to try again.'} />
          </p>
        )}
        <div className="progress-module-grid">
          <Module
            icon={<BookOpen size={24} />}
            tone="mint"
            title="Daily Words"
            value={extra?.wordLevels === undefined ? '—' : `${extra.wordLevels}/520`}
            detail="A–Z levels passed"
            percent={extra?.wordLevels === undefined ? undefined : (extra.wordLevels / 520) * 100}
            action={() => navigate('words')}
          />
          <Module
            icon={<PenLine size={24} />}
            tone="lilac"
            title="Application Writing"
            value={extra?.writing ? `${extra.writing.en + extra.writing.hi}/100` : '—'}
            detail={
              extra?.writing
                ? `English ${extra.writing.en}/50 · Hindi ${extra.writing.hi}/50`
                : 'English and Hindi levels'
            }
            percent={extra?.writing ? extra.writing.en + extra.writing.hi : undefined}
            action={() => navigate('writing')}
          />
          <Module
            icon={<ClipboardCheck size={24} />}
            tone="peach"
            title="Daily Quiz"
            value={number(extra?.summary?.daily?.count)}
            detail={
              extra?.summary?.daily?.average == null
                ? 'Quizzes completed'
                : `Quizzes completed · ${extra.summary.daily.average}% average`
            }
            action={() => navigate('quiz')}
          />
          <Module
            icon={<Star size={24} />}
            tone="sky"
            title="Weekly Test"
            value={number(extra?.summary?.weekly?.count)}
            detail={
              extra?.summary?.weekly?.average == null
                ? 'Tests completed'
                : `Tests completed · ${extra.summary.weekly.average}% average`
            }
            action={openWeekly}
          />
          <Module
            icon={<Lightbulb size={24} />}
            tone="gold"
            title="GK & Skills"
            value={number(extra?.summary?.knowledge)}
            detail="Topics learned"
            action={() => navigate('knowledge')}
          />
          <Module
            icon={<Gamepad2 size={24} />}
            tone="rose"
            title="Games"
            value={number(extra?.games)}
            detail="Rounds finished"
            action={() => navigate('games')}
          />
        </div>
        <details className="progress-more">
          <summary>
            <UiText text="More learning activity" /> <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <div>
            <span><UiText text="Earlier daily words learned" /></span>
            <strong>{number(extra?.summary?.words)}</strong>
          </div>
          <div>
            <span><UiText text="Earlier word tests" /></span>
            <strong>{number(extra?.summary?.word_tests)}</strong>
          </div>
          <div>
            <span><UiText text="Course lesson days finished" /></span>
            <strong>{number(extra?.courseDays)}</strong>
          </div>
        </details>
      </section>

      <div className="progress-bottom">
        <section className="progress-calendar-card" aria-labelledby="calendar-title">
          <div className="progress-section-heading">
            <div>
              <span className="eyebrow">
                <UiText text={'Little steps, big change'} />
              </span>
              <h2 id="calendar-title">
                <UiText text={'Practice calendar'} />
              </h2>
            </div>
            <CalendarDays size={23} aria-hidden="true" />
          </div>
          <p>
            <UiText text={'Days with a passed practice level in the last four weeks.'} />
          </p>
          <div className="progress-calendar-grid">
            {calendar.map((day) => (
              <div
                key={day}
                className="progress-calendar-day"
                data-passed={passedDays.has(day)}
                data-today={day === today}
                title={`${formatDay(day)}: ${t(passedDays.has(day) ? 'Level passed' : 'No passed level')}`}
                aria-label={`${formatWeekday(day)}, ${formatDay(day)}: ${t(passedDays.has(day) ? 'Level passed' : 'No passed level')}`}
              >
                <small aria-hidden="true">{formatWeekday(day).slice(0, plan.language === 'hi' ? 2 : 1)}</small>
                <span aria-hidden="true">
                  {passedDays.has(day) ? (
                    <Check size={15} strokeWidth={3} />
                  ) : (
                    new Date(`${day}T00:00:00Z`).getUTCDate()
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section className="progress-recent-card" aria-labelledby="recent-title">
          <div className="progress-section-heading">
            <div>
              <span className="eyebrow"><UiText text="Your story so far" /></span>
              <h2 id="recent-title">
                <UiText text={'Recent practice'} />
              </h2>
            </div>
            <Trophy size={22} aria-hidden="true" />
          </div>
          {history.length ? (
            <div className="progress-recent-list">
              {history.map((row) => (
                <div key={row.id}>
                  <span className="progress-recent-mark" data-passed={row.passed}>
                    {row.passed ? <Check size={18} /> : <RefreshCw size={18} />}
                  </span>
                  <span>
                    <strong>
                      <UiText text="Level" /> {row.level} · <UiText text={row.passed ? 'Passed' : 'Retry required'} />
                    </strong>
                    <small>
                      {formatDay(row.day)} · {row.language.toUpperCase()}
                    </small>
                  </span>
                  <b>
                    {row.score ?? '—'}/{row.total}
                  </b>
                </div>
              ))}
            </div>
          ) : (
            <p>
              <UiText text={'Your practice story starts with the first step. You’ve got this!'} />
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
