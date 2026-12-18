import {useLiveData} from './liveSync';
import { UiText } from './learnerLanguage';
import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, CalendarDays, Check, ChevronDown, ClipboardCheck, Flame, Gamepad2, Lightbulb, LockKeyhole, PenLine, RefreshCw, Sparkles, Star, Target, Trophy } from 'lucide-react';
import { addDays, streakDays, supabase } from './api';
import { studyRpc } from './study';
import type { PracticeOverview } from './Practice';
import type { PracticeHistory } from './LearnerDashboard';
import type { LearningPlan } from './types';
import './progress.css';

type Summary = { knowledge: number; words: number; word_tests: number;
  daily: { count: number; average: number | null }; weekly: { count: number; average: number | null } };
type Extra = { summary?: Summary; wordLevels?: number; writing?: { en: number; hi: number }; games?: number; courseDays?: number; unavailable: boolean };
const tiers = [
  { name: 'Beginner', start: 1, end: 10, icon: '✦', tone: 'peach' },
  { name: 'Foundation', start: 11, end: 30, icon: '✿', tone: 'mint' },
  { name: 'Intermediate', start: 31, end: 60, icon: '◆', tone: 'sky' },
  { name: 'Advanced', start: 61, end: 100, icon: '✺', tone: 'lilac' },
  { name: 'Master', start: 101, end: 150, icon: '★', tone: 'gold' },
] as const;
const prettyDay = (day: string) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
const weekday = (day: string) => new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
const number = (value: number | undefined) => value === undefined ? '—' : value.toLocaleString();

export function useProgressActivity(currentLevel: number) {
  const [extra, setExtra] = useState<Extra | null>(null);
  const [refresh, setRefresh] = useState(0);
  const {own,content}=useLiveData();
  useEffect(() => {
    let active = true;
    async function load() {
      const results = await Promise.allSettled([
        studyRpc<Summary>('study_progress_summary'),
        studyRpc<{ completed: number }>('word_course_state'),
        supabase!.from('application_writing_progress').select('language,passed_levels'),
        supabase!.from('game_results').select('id', { count: 'exact', head: true }),
        supabase!.from('course_day_progress').select('completed_days'),
      ]);
      if (!active) return;
      const [summary, words, writing, games, course] = results;
      const data: Extra = { unavailable: results.some(result => result.status === 'rejected') };
      if (summary.status === 'fulfilled') data.summary = summary.value;
      if (words.status === 'fulfilled') data.wordLevels = words.value.completed;
      if (writing.status === 'fulfilled' && !writing.value.error) {
        data.writing = { en: 0, hi: 0 };
        for (const row of writing.value.data ?? []) if (row.language === 'en' || row.language === 'hi') data.writing[row.language as 'en' | 'hi'] = row.passed_levels;
      } else data.unavailable = true;
      if (games.status === 'fulfilled' && !games.value.error) data.games = games.value.count ?? 0;
      else data.unavailable = true;
      if (course.status === 'fulfilled' && !course.value.error) data.courseDays = (course.value.data ?? []).reduce((sum, row) => sum + row.completed_days, 0);
      else data.unavailable = true;
      setExtra(data);
    }
    void load();
    const onVisible = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; document.removeEventListener('visibilitychange', onVisible); };
  }, [refresh, currentLevel,own,content]);
  return {extra, refreshActivity: () => { setExtra(null); setRefresh(value => value + 1); }};
}
export function ProgressPage({ plan, overview, history, assignedStart, navigate, openWeekly }: {
  plan: LearningPlan; overview: PracticeOverview; history: PracticeHistory[]; assignedStart: number;
  navigate: (section: 'practice' | 'quiz' | 'knowledge' | 'words' | 'writing' | 'games') => void; openWeekly: () => void;
}) {
  const {extra,refreshActivity}=useProgressActivity(overview.step);

  const completed = overview.step > 150;
  const assignedTotal = 151 - assignedStart;
  const passed = Math.max(0, Math.min(overview.step, 151) - assignedStart);
  const percent = Math.round(100 * passed / assignedTotal);
  const passedDays = new Set(history.filter(row => row.passed).map(row => row.day));
  const streak = streakDays(passedDays, overview.today);
  const oldestStreakDay = addDays(overview.today, passedDays.has(overview.today) ? 1 - streak : -streak);
  const streakLabel = `${streak}${streak > 0 && history.length === 100 && history.at(-1)?.day === oldestStreakDay ? '+' : ''}`;
  const latest = history.find(row => row.score !== null);
  const calendar = Array.from({ length: 28 }, (_, index) => addDays(overview.today, index - 27));
  const firstName = plan.display_name.trim().split(/\s+/)[0] || 'Learner';

  return <div className="progress-world">
    <header className="progress-world-hero">
      <div className="progress-world-copy">
        <span className="eyebrow"><Sparkles size={16} aria-hidden="true"/> <UiText text={"Your learning journey"}/></span>
        <h1><UiText text={"Look how far you’ve come,"}/> {firstName}!</h1>
        <p>{<UiText text={completed ? 'You finished your assigned practice path. Every step was earned.' : `You’re on ${overview.level} step ${overview.step}. Pass each step and the level mastery check to keep growing.`}/>}</p>
        {overview.pace&&!completed&&<p>{overview.pace.passed_today}/{overview.pace.daily_steps} <UiText text="steps today · ~"/>{overview.pace.estimated_days} <UiText text="successful study days remaining at your selected pace."/></p>}
        <div className="progress-hero-meter"><span><strong>{passed}</strong> of {assignedTotal} assigned steps passed</span><strong>{percent}%</strong></div>
        <div className="progress-hero-track" role="progressbar" aria-label="Assigned practice steps passed" aria-valuenow={passed} aria-valuemin={0} aria-valuemax={assignedTotal}><i style={{ width: `${percent}%` }}/></div>
        <button className="progress-hero-action" onClick={() => navigate('practice')}>{<UiText text={completed ? 'Open Master Hub' : overview.attempt && !overview.attempt.finished ? 'Resume practice' : 'Continue practice'}/>} <ArrowRight size={18} aria-hidden="true"/></button>
      </div>
      <div className="progress-world-art" aria-hidden="true"><span className="progress-spark progress-spark-one">✦</span><span className="progress-spark progress-spark-two">✿</span>
        <div className="progress-mascot-halo"/><div className="progress-mascot-book"><span className="progress-mascot-spine"/><span className="progress-mascot-eye"/><span className="progress-mascot-eye"/><span className="progress-mascot-smile"/></div>
        <div className="progress-mascot-star"><Star size={31} fill="currentColor"/></div></div>
    </header>

    <section className="progress-snapshot" aria-label="Practice at a glance">
      <div><span className="progress-snapshot-icon"><Trophy size={22}/></span><small><UiText text={"Current level"}/></small><strong>{<UiText text={completed ? 'Master' : overview.level}/>}</strong><span>{<UiText text={completed ? 'Path complete' : `Path step ${overview.learning_day ?? passed + 1}`}/>}</span></div>
      <div><span className="progress-snapshot-icon"><Flame size={22}/></span><small><UiText text={"Practice streak"}/></small><strong>{streakLabel} <em>{<UiText text={streak === 1 ? 'day' : 'days'}/>}</em></strong><span>{<UiText text={passedDays.has(overview.today) ? 'Today counts!' : 'Pass today’s step to grow it'}/>}</span></div>
      <div><span className="progress-snapshot-icon"><Target size={22}/></span><small><UiText text={"Latest practice"}/></small><strong>{latest ? `${latest.score}/${latest.total}` : '—'}</strong><span>{<UiText text={latest ? latest.passed ? 'Step passed' : 'Ready for a retry' : 'Your first score is waiting'}/>}</span></div>
      <div><span className="progress-snapshot-icon"><Gamepad2 size={22}/></span><small><UiText text={"Games played"}/></small><strong>{number(extra?.games)}</strong><span><UiText text={"Fun counts as practice"}/></span></div>
    </section>

    <section className="progress-section" aria-labelledby="path-title"><div className="progress-section-heading"><div><span className="eyebrow"><UiText text={"The big adventure"}/></span><h2 id="path-title"><UiText text={"Your level journey"}/></h2></div><span>{passed} / {assignedTotal} steps</span></div>
      <div className="progress-levels">{tiers.map(tier => {
        const start = Math.max(tier.start, assignedStart);
        const skipped = tier.end < assignedStart;
        const total = Math.max(0, tier.end - start + 1);
        const done = Math.max(0, Math.min(overview.step - start, total));
        const locked = !skipped && overview.step < start;
        return <article className={`progress-level progress-level-${tier.tone}`} key={tier.name}>
          <span className="progress-level-icon" aria-hidden="true">{skipped ? '↗' : locked ? <LockKeyhole size={22}/> : tier.icon}</span>
          <div className="progress-level-content"><div className="progress-level-title"><h3>{<UiText text={tier.name}/>}</h3><strong>{<UiText text={skipped ? 'Placed ahead' : `${done}/${total}`}/>}</strong></div>
            <p>{<UiText text={skipped ? 'Your level check placed you beyond this stage.' : locked ? 'Unlocks after the previous level.' : done === total ? 'Level complete! Amazing work.' : overview.step >= start && overview.step <= tier.end ? 'You’re growing here now.' : 'Keep your momentum going.'}/>}</p>
            {!skipped && <div className="progress-level-meter" role="progressbar" aria-label={`${tier.name} steps passed`} aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}><i style={{width:`${Math.round(done / total * 100)}%`}}/></div>}
          </div><span className="progress-level-status" aria-hidden="true">{skipped ? <ArrowRight size={17}/> : done === total ? <Check size={18}/> : locked ? <LockKeyhole size={17}/> : <Sparkles size={18}/>}</span>
        </article>;
      })}</div>
      {assignedStart > 1 && <p className="progress-placement-note">Your level check placed you at {overview.placement?.result_level}. Earlier steps were not assigned.</p>}
    </section>

    <section className="progress-section" aria-labelledby="all-title"><div className="progress-section-heading"><div><span className="eyebrow">Every effort adds up</span><h2 id="all-title">Across Brahmastra</h2></div><button className="progress-refresh" onClick={refreshActivity}><RefreshCw size={16}/> <UiText text={"Refresh"}/></button></div>
      {!extra && <p className="progress-data-note" role="status"><UiText text={"Syncing your saved activity…"}/></p>}
      {extra?.unavailable && <p className="progress-data-note" role="status"><UiText text={"Some activity could not load. Use Refresh to try again."}/></p>}
      <div className="progress-module-grid">
        <Module icon={<BookOpen size={24}/>} tone="mint" title="Daily Words" value={extra?.wordLevels === undefined ? '—' : `${extra.wordLevels}/520`} detail="A–Z levels passed" percent={extra?.wordLevels === undefined ? undefined : extra.wordLevels / 520 * 100} action={() => navigate('words')}/>
        <Module icon={<PenLine size={24}/>} tone="lilac" title="Application Writing" value={extra?.writing ? `${extra.writing.en + extra.writing.hi}/100` : '—'} detail={extra?.writing ? `English ${extra.writing.en}/50 · Hindi ${extra.writing.hi}/50` : 'English and Hindi levels'} percent={extra?.writing ? (extra.writing.en + extra.writing.hi) : undefined} action={() => navigate('writing')}/>
        <Module icon={<ClipboardCheck size={24}/>} tone="peach" title="Daily Quiz" value={number(extra?.summary?.daily?.count)} detail={extra?.summary?.daily?.average == null ? 'Quizzes completed' : `Quizzes completed · ${extra.summary.daily.average}% average`} action={() => navigate('quiz')}/>
        <Module icon={<Star size={24}/>} tone="sky" title="Weekly Test" value={number(extra?.summary?.weekly?.count)} detail={extra?.summary?.weekly?.average == null ? 'Tests completed' : `Tests completed · ${extra.summary.weekly.average}% average`} action={openWeekly}/>
        <Module icon={<Lightbulb size={24}/>} tone="gold" title="GK & Skills" value={number(extra?.summary?.knowledge)} detail="Topics learned" action={() => navigate('knowledge')}/>
        <Module icon={<Gamepad2 size={24}/>} tone="rose" title="Games" value={number(extra?.games)} detail="Rounds finished" action={() => navigate('games')}/>
      </div>
      <details className="progress-more"><summary>More learning activity <ChevronDown size={18} aria-hidden="true"/></summary><div><span>Earlier daily words learned</span><strong>{number(extra?.summary?.words)}</strong></div><div><span>Earlier word tests</span><strong>{number(extra?.summary?.word_tests)}</strong></div><div><span>Course lesson days finished</span><strong>{number(extra?.courseDays)}</strong></div></details>
    </section>

    <div className="progress-bottom"><section className="progress-calendar-card" aria-labelledby="calendar-title"><div className="progress-section-heading"><div><span className="eyebrow"><UiText text={"Little steps, big change"}/></span><h2 id="calendar-title"><UiText text={"Practice calendar"}/></h2></div><CalendarDays size={23} aria-hidden="true"/></div>
      <p><UiText text={"Days with a passed practice step in the last four weeks."}/></p><div className="progress-calendar-grid">{calendar.map(day => <div key={day} className="progress-calendar-day" data-passed={passedDays.has(day)} data-today={day === overview.today} title={`${prettyDay(day)}: ${passedDays.has(day) ? 'Step passed' : 'No passed step'}`} aria-label={`${weekday(day)}, ${prettyDay(day)}: ${passedDays.has(day) ? 'step passed' : 'no passed step'}`}><small aria-hidden="true">{weekday(day).slice(0,1)}</small><span aria-hidden="true">{passedDays.has(day) ? <Check size={15} strokeWidth={3}/> : new Date(`${day}T00:00:00Z`).getUTCDate()}</span></div>)}</div></section>
      <section className="progress-recent-card" aria-labelledby="recent-title"><div className="progress-section-heading"><div><span className="eyebrow">Your story so far</span><h2 id="recent-title"><UiText text={"Recent practice"}/></h2></div><Trophy size={22} aria-hidden="true"/></div>
        {history.length ? <div className="progress-recent-list">{history.slice(0,6).map((row,index) => <div key={row.id ?? `${row.day}-${row.step}-${row.attempt}-${index}`}><span className="progress-recent-mark" data-passed={row.passed}>{row.passed ? <Check size={18}/> : row.score === null ? <BookOpen size={18}/> : <RefreshCw size={18}/>}</span><span><strong><UiText text={"Step"}/> {row.step} · {row.score === null ? 'In progress' : row.passed ? 'Passed' : 'Try again'}</strong><small>{prettyDay(row.day)} · Attempt {row.attempt}</small></span><b>{row.score === null ? '—' : `${row.score}/${row.total}`}</b></div>)}</div>
          : <p><UiText text={"Your practice story starts with the first step. You’ve got this!"}/></p>}
      </section></div>
  </div>;
}

export function Module({icon, tone, title, value, detail, percent, action}: { icon: ReactNode; tone: string; title: string; value: string; detail: string; percent?: number; action: () => void }) {
  return <button className={`progress-module progress-module-${tone}`} onClick={action}><span className="progress-module-icon" aria-hidden="true">{icon}</span><span className="progress-module-body"><strong>{<UiText text={title}/>}</strong><b>{value}</b><small>{<UiText text={detail}/>}</small>{percent !== undefined && <span className="progress-module-meter" aria-hidden="true"><i style={{width:`${Math.max(0,Math.min(100,percent))}%`}}/></span>}</span><ArrowRight className="progress-module-arrow" size={18} aria-hidden="true"/></button>;
}
