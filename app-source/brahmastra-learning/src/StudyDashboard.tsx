import { ArrowRight, BookOpen, CalendarDays, Check, Clock3, Flame, Gamepad2, House, Lightbulb, ListChecks, LockKeyhole, Medal, Pencil, Sparkles, Star, Target, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { addDays, dayIn, streakDays, supabase } from './api';
import { studyMinutes, studyRpc } from './study';
import type { StudyCourse, StudyDay } from './study';
import { levels, type LearningPlan, type Lesson, type Progress, type Result, type Section, type WordReview } from './types';
import { coursePath } from './journey';
import { LevelProgress } from './LevelProgress';

type CourseProps = { plan: LearningPlan; course: StudyCourse; lessons: Lesson[]; progress: Progress[]; open: (lesson: Lesson) => void; refreshCourse?: () => Promise<void> };

export function DashboardStickers() {
  return <div className="dashboard-stickers" aria-hidden="true">
    <span className="dashboard-sticker sticker-star"><Star size={31} fill="currentColor" /></span>
    <span className="dashboard-sticker sticker-pencil"><Pencil size={29} /></span>
    <span className="dashboard-sticker sticker-book"><BookOpen size={34} /></span>
  </div>;
}

export function PlanSticker() {
  return <div className="plan-sticker" aria-hidden="true">
    <Sparkles className="plan-sticker-spark" size={24} />
    <span className="dashboard-sticker plan-sticker-book"><span className="plan-sticker-face" /></span>
    <span className="dashboard-sticker plan-sticker-pencil"><Pencil size={21} /></span>
  </div>;
}

function DashboardBook() {
  return <div className="book-scene" aria-hidden="true">
    <span className="book-spark one">✦</span><span className="book-spark two">✧</span>
    <div className="book-mascot">
      <div className="book-face"><span className="book-eye" /><span className="book-eye" /><span className="book-smile" /></div>
      <div className="book-spine" />
    </div>
    <span className="book-pencil">✏</span>
  </div>;
}

export function DashboardThemePreview({ plan, open }: { plan: LearningPlan; open: () => void }) {
  return <button type="button" className="dashboard-theme-example" onClick={open} aria-label="Open full dashboard preview">
    <span className="theme-preview-caption">Dashboard preview <span>View full screen <ArrowRight size={14} /></span></span>
    <div className="dashboard-canvas dashboard-theme-preview" data-theme={plan.theme ?? 'violet'} aria-hidden="true">
      <span className="theme-preview-home"><House size={13} /> Home</span>
      <div className="learner-hero">
        <div className="theme-preview-welcome">
          <strong>Welcome back, {plan.display_name || 'Learner'}!</strong>
          <span>{plan.minutes} min daily goal</span>
        </div>
        <div className="theme-preview-book"><DashboardBook /></div>
      </div>
      <div className="theme-preview-metrics">
        <span className="cartoon-card"><span className="dashboard-sticker card-sticker"><CalendarDays size={14} /></span></span>
        <span className="cartoon-card cartoon-peach"><span className="dashboard-sticker card-sticker"><Flame size={14} /></span></span>
        <span className="cartoon-card cartoon-mint"><span className="dashboard-sticker card-sticker"><Clock3 size={14} /></span></span>
        <span className="cartoon-card cartoon-blue"><span className="dashboard-sticker card-sticker"><Target size={14} /></span></span>
      </div>
      <div className="today-plan theme-preview-plan">
        <div><strong>Today’s learning plan</strong><span className="button primary">Start Learning <ArrowRight size={13} /></span></div>
        <PlanSticker />
      </div>
    </div>
  </button>;
}

function goal(plan: LearningPlan, course: StudyCourse) {
  const days = course.days.filter(day => day.completed_on).map(day => day.completed_on!);
  return { days, remaining: Math.max(0, plan.target_days - days.length),
    percent: Math.min(100, Math.round(days.length * 100 / plan.target_days)) };
}

export function CourseHome({ plan, course, lessons, progress, open, go, refreshCourse }: CourseProps & { go: (section: Section) => void }) {
  const { remaining, percent, days } = goal(plan, course);
  const active = course.days.find(day => !day.completed_on);
  const today = active ?? course.days.find(day => day.completed_on === course.today);
  const next = lessons.find(lesson => lesson.id === active?.tasks.find(task => !task.completed_on)?.lesson_id);
  const target = today?.target_minutes ?? plan.minutes;
  const minutes = studyMinutes(course, course.today);
  const continuing = Boolean(active && (active.assigned_on < course.today || active.tasks.some(task => task.completed_on)));
  const language=plan.language==='both'?'English + हिन्दी':plan.language==='hi'?'हिन्दी':'English';
  return <div className="journey-page course-home learner-home">
    <section className="learner-hero"><div className="learner-hero-copy"><span className="eyebrow"><Sparkles size={16}/> Your learning adventure</span>
      <h1>Welcome back, {plan.display_name}!</h1><p>{language} · {plan.start_level} to {plan.target_level}</p>
      <div className="learner-hero-actions">{next&&<button className="button hero-start" onClick={()=>open(next)}>{continuing?'Continue today’s lesson':'Start today’s lesson'} <ArrowRight size={18}/></button>}
        <span>{plan.minutes} min daily goal</span></div></div>
      <DashboardBook />
    </section>
    <div className="learner-metrics">
      <div className="metric-card cartoon-card"><span className="dashboard-sticker card-sticker" aria-hidden="true"><CalendarDays size={24}/></span><strong>{remaining}<small> / {plan.target_days}</small></strong><span className="metric-label">study days left</span><div className="meter" role="progressbar" aria-label="Study goal progress" aria-valuenow={Math.min(plan.target_days,days.length)} aria-valuemin={0} aria-valuemax={plan.target_days}><i style={{width:percent+'%'}}/></div><small>{days.length} study days complete</small></div>
      <div className="metric-card cartoon-card cartoon-peach"><span className="dashboard-sticker card-sticker" aria-hidden="true"><Flame size={24}/></span><strong>{streakDays(new Set(days),course.today)} <small>days</small></strong><span className="metric-label">lesson streak</span><small>Build your learning habit</small></div>
      <div className="metric-card cartoon-card cartoon-mint"><span className="dashboard-sticker card-sticker" aria-hidden="true"><Clock3 size={24}/></span><strong>{minutes}<small> / {target} min</small></strong><span className="metric-label">completed lesson minutes</span><small>{Math.floor((course.activity[course.today]??0)/60)} min active study time</small></div>
      <div className="metric-card cartoon-card cartoon-blue"><span className="dashboard-sticker card-sticker" aria-hidden="true"><Target size={24}/></span><strong>{percent}%</strong><span className="metric-label">study goal progress</span><small>{plan.minutes} min daily target</small></div>
    </div>
    <section className="panel study-focus today-plan"><div className="today-plan-head"><div><span className="eyebrow"><Sparkles size={15}/> Made for your goal</span><h2>Today’s learning plan</h2>
      <p>{today?`Study day ${today.number} · Week ${Math.ceil(today.number/7)}`:remaining?'Complete current-level skill practice below while more lessons are prepared.':'You’ve reached your study-day goal. Keep practising any remaining skills below.'}</p>
      {today?.completed_on?<span className="study-state complete"><Check size={16}/> Complete</span>:today&&<span className="today-plan-badge">{target} min plan</span>}</div>
      <PlanSticker />
    </div>
      {today&&<StudyTasks day={today} lessons={lessons} open={open} accessible={course.accessible_lessons}/>}
      {next&&<button className="button primary today-start" onClick={()=>open(next)}>{continuing?'Continue Learning':'Start Learning'} <ArrowRight size={18}/></button>}
      <p className="study-note"><Clock3 size={16}/> {Math.floor((course.activity[course.today]??0)/60)} min active study time today</p>
    </section>
    <LevelProgress plan={plan} lessons={lessons} open={open} refreshCourse={refreshCourse}/>
    <div className="journey-actions learner-actions">
      <button className="cartoon-card" onClick={()=>go('quiz')}><span className="dashboard-sticker card-sticker" aria-hidden="true"><ListChecks/></span><strong>Quizzes & tests</strong><span>Check your understanding</span></button>
      <button className="cartoon-card cartoon-peach" onClick={()=>go('words')}><span className="dashboard-sticker card-sticker" aria-hidden="true"><Sparkles/></span><strong>Daily Words</strong><span>Remember new meanings</span></button>
      <button className="cartoon-card cartoon-mint" onClick={()=>go('knowledge')}><span className="dashboard-sticker card-sticker" aria-hidden="true"><Lightbulb/></span><strong>GK & Skills</strong><span>Learn useful facts</span></button>
      <button className="cartoon-card cartoon-blue" onClick={()=>go('games')}><span className="dashboard-sticker card-sticker" aria-hidden="true"><Gamepad2/></span><strong>Learning games</strong><span>Practise by playing</span></button>
    </div>
    <button className="feature-card learner-progress-link" onClick={()=>go('progress')}><span className="feature-icon"><Trophy size={22}/></span><span><strong>My progress</strong><small>Study calendar, assessments and skill practice</small></span><ArrowRight size={18}/></button>
    {!progress.length&&<button className="text-button" onClick={()=>go('placement')}>Find your starting level <ArrowRight size={16}/></button>}
    <p className="journey-hint">A study day counts after its assigned lessons pass assessment. Missed days carry forward. Completed lesson minutes and active study time are shown separately.</p>
  </div>;
}

function StudyTasks({ day, lessons, open, accessible }: { day: StudyDay; lessons: Lesson[]; open: CourseProps['open']; accessible?: string[] }) {
  const current = day.tasks.findIndex(task => !task.completed_on);
  return <div className="lesson-list">{day.tasks.map((task, index) => {
    const lesson = lessons.find(item => item.id === task.lesson_id);
    const locked = (accessible && !accessible.includes(task.lesson_id)) || (!task.completed_on && current !== index);
    return <button className="lesson-row" key={task.lesson_id} disabled={!lesson || locked} onClick={() => lesson && open(lesson)}>
      <span className={`row-icon ${task.completed_on ? 'mint' : 'violet'}`}>{task.completed_on ? <Check/> : locked ? <LockKeyhole/> : <BookOpen/>}</span>
      <span className="row-text"><strong lang={lesson?.track}>{lesson?.title ?? 'Lesson unavailable'}</strong>
        <small>{locked ? 'Locked' : task.completed_on ? 'Completed · Revision' : 'Current lesson'}{lesson ? ` · ${lesson.track === 'hi' ? 'हिन्दी' : 'English'} · ${lesson.level}` : ''}</small></span>
      <span className="row-time">{task.minutes} min</span>
    </button>;
  })}</div>;
}

export function StudyLessons({ plan, course, lessons, progress, open, refreshCourse }: CourseProps) {
  const [guidance,setGuidance] = useState<{milestones:{title:string;description:string}[]}|null>(null);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        let current = await studyRpc<typeof guidance>('get_course_guidance');
        if (!current && supabase) {
          await supabase.functions.invoke('learning-planner',{body:{purpose:'roadmap'}});
          current = await studyRpc<typeof guidance>('get_course_guidance');
        }
        if (active) setGuidance(current);
      } catch { /* The assigned course remains available independently. */ }
    }
    void load(); return () => { active=false; };
  }, [plan.language,plan.start_level,plan.target_level,plan.target_days,plan.minutes]);
  const [week, setWeek] = useState(() => Math.max(1, Math.ceil((course.days.at(-1)?.number ?? 1) / 7)));
  const weeks = Math.ceil(Math.max(plan.target_days, course.days.length) / 7);
  const path = coursePath(lessons, plan, progress);
  const scheduled = new Set(course.days.flatMap(day => day.tasks.map(task => task.lesson_id)));
  const revision = path.ordered.filter(lesson => (!course.accessible_lessons || course.accessible_lessons.includes(lesson.id)) && !scheduled.has(lesson.id) && progress.some(item => item.lesson_id === lesson.id));
  const from = (week - 1) * 7 + 1;
  const last = Math.min(week * 7, Math.max(plan.target_days, course.days.length));
  return <div className="journey-page study-lessons-page">
    <header className="lesson-hero">
      <div><span className="eyebrow"><Sparkles size={16} /> Your learning adventure</span><h1>Your lessons</h1>
        <p>Pass each assessment with 80% or higher to unlock the next lesson. Pass all six skills to unlock the next level.</p></div>
      <div className="lesson-mascot" aria-hidden="true"><Star className="lesson-mascot-star" size={22} fill="currentColor" />
        <div className="lesson-mascot-book"><span className="lesson-mascot-eyes" /><span className="lesson-mascot-smile" /></div>
        <Pencil className="lesson-mascot-pencil" size={35} /></div>
    </header>
    <LevelProgress plan={plan} lessons={lessons} open={open} refreshCourse={refreshCourse}/>
    {guidance && <details className="panel study-focus"><summary>Your course milestones</summary><ol>{guidance.milestones.map((phase,index) =>
      <li key={index}><strong>{phase.title}</strong><p>{phase.description}</p></li>)}</ol></details>}
    <div className="quiz-actions"><button className="button outline" onClick={() => setWeek(week - 1)} disabled={week <= 1}>Previous week</button>
      <strong>Week {week} of {weeks}</strong><button className="button outline" onClick={() => setWeek(week + 1)} disabled={week >= weeks}>Next week</button></div>
    {Array.from({ length: Math.max(0,last - from + 1) }, (_, offset) => from + offset).map(number => {
      const day = course.days.find(item => item.number === number);
      return day ? <section className="panel study-focus lesson-day-card" key={number}><h2>Study day {number}</h2><StudyTasks day={day} lessons={lessons} open={open} accessible={course.accessible_lessons}/></section>
        : <div key={number} className="locked-day"><LockKeyhole size={18}/><strong>Study day {number}</strong><span>Locked</span></div>;
    })}
    {revision.length > 0 && <section className="panel study-focus"><h2>Earlier lessons</h2><div className="lesson-list">
      {revision.map(lesson => <button className="lesson-row" key={lesson.id} onClick={() => open(lesson)}><span className="row-icon mint"><Check/></span><span className="row-text"><strong>{lesson.title}</strong><small>Completed · Revision</small></span></button>)}
    </div></section>}
  </div>;
}

function longestStreak(days: string[]) {
  let run = 0, longest = 0, previous = '';
  for (const day of [...days].sort()) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(run, longest);
    previous = day;
  }
  return longest;
}

export function ProgressTracker({ plan, course, lessons, progress, results, reviews, timezone, settings }: Omit<CourseProps, 'open'> & {
  results: Result[]; reviews: WordReview[]; timezone: string; settings: () => void;
}) {
  const [month, setMonth] = useState(course.today.slice(0,7));
  const [skips, setSkips] = useState<number | null>(null);
  const [skills, setSkills] = useState<Record<string,number> | null>(null);
  const [summary, setSummary] = useState<{
    knowledge: number; words: number; word_tests: number;
    daily: { count: number; average: number | null }; weekly: { count: number; average: number | null };
  } | null>(null);
  useEffect(() => {
    let active = true;
    studyRpc<number>('study_optional_skip_count').then(data => { if (active) setSkips(data); }).catch(() => undefined);
    studyRpc<Record<string,number>>('study_skill_evidence').then(data => { if (active) setSkills(data); }).catch(() => undefined);
    studyRpc<NonNullable<typeof summary>>('study_progress_summary').then(data => { if (active) setSummary(data); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const { days, remaining, percent } = goal(plan, course);
  const path = coursePath(lessons, plan, progress);
  const first = dayIn(timezone, new Date(plan.created_at));
  const finishedDates = new Set(days);
  const incompleteDates = new Set([
    ...Object.keys(course.activity),
    ...course.days.flatMap(day => day.tasks.flatMap(task => task.completed_on ? [task.completed_on] : [])),
    ...course.attempts.map(attempt => dayIn(timezone, new Date(attempt.created_at))),
  ].filter(day => day >= first && !finishedDates.has(day)));
  const end = remaining === 0 ? [...days].sort().at(-1) ?? course.today : course.today;
  const elapsed = Math.max(0, Math.floor((Date.parse(end) - Date.parse(first)) / 86400000));
  const missed = Math.max(0, elapsed - [...new Set([...days,...incompleteDates])].filter(day => day >= first && day < end).length);
  const activeMinutes = Math.floor(Object.values(course.activity).reduce((sum, value) => sum + value, 0) / 60);
  const start = new Date(month + '-01T00:00:00Z');
  const count = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  function changeMonth(delta: number) {
    setMonth(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + delta, 1)).toISOString().slice(0,7));
  }
  const scores = new Map<string, number>();
  course.attempts.forEach(attempt => scores.set(attempt.lesson_id, Math.max(scores.get(attempt.lesson_id) ?? 0, attempt.score)));
  const scoreValues = [...scores.values()];
  const stats = [
    ['Course days',plan.target_days],['Completed days',days.length],['Remaining days',remaining],['Missed calendar days',missed],
    ['Incomplete calendar days',incompleteDates.size],['Skipped optional activities',skips ?? '—'],['Completed lessons',progress.length],['Published lessons pending',path.remaining.length],
    ['Passed assessments',course.attempts.filter(item => item.status === 'passed').length],
    ['Failed assessments',course.attempts.filter(item => item.status === 'retry').length],
    ['Retry attempts',course.attempts.length - scores.size],['Active study minutes',activeMinutes],
    ['Today’s lesson minutes',`${studyMinutes(course,course.today)}/${course.days.find(day => !day.completed_on || day.completed_on === course.today)?.target_minutes ?? plan.minutes}`],
    ['Current streak',streakDays(finishedDates,course.today)],['Longest streak',longestStreak(days)],
    ['Vocabulary reviewed',reviews.length],['Words mastered',reviews.filter(word => word.strength >= 4).length],
    ['Words marked learned',summary?.words ?? '—'],['Vocabulary tests taken',summary?.word_tests ?? '—'],
    ['GK & Skills topics completed',summary?.knowledge ?? '—'],
    ['Daily quizzes taken',summary?.daily.count ?? results.length],['Daily Quiz average',summary?.daily.average != null ? summary.daily.average+'%' : '—'],
    ['Weekly tests taken',summary?.weekly.count ?? '—'],['Weekly Test average',summary?.weekly.average != null ? summary.weekly.average+'%' : '—'],
  ];
  return <div className="journey-page progress-page">
    <header className="progress-journey-hero">
      <div><span className="eyebrow"><Sparkles size={16} /> Your learning journey</span><h1>My progress</h1>
        <p>{days.length} of {plan.target_days} study days complete</p>
        <div className="progress-track" role="progressbar" aria-label="Course goal" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <span className="progress-track-fill" style={{ width: percent + '%' }} /></div>
        <strong className="progress-percent">{percent}% of your goal</strong></div>
      <div className="progress-journey-art" aria-hidden="true"><Star size={29} fill="currentColor" /><div className="progress-book-face"><span /></div><Medal size={34} /></div>
    </header>
    <div className="progress-highlights" aria-label="Learning highlights">
      <div><span><CalendarDays size={24} /></span><strong>{days.length}</strong><small>Study days complete</small></div>
      <div><span><Flame size={24} /></span><strong>{streakDays(finishedDates,course.today)}</strong><small>Current streak</small></div>
      <div><span><BookOpen size={24} /></span><strong>{progress.length}</strong><small>Lessons completed</small></div>
      <div><span><Clock3 size={24} /></span><strong>{activeMinutes}</strong><small>Active study minutes</small></div>
    </div>
    <details className="progress-details"><summary>All learning numbers <ArrowRight size={17} /></summary>
      <dl>{stats.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </details>
    <section className="panel study-focus progress-assessment"><h2><Trophy size={23} /> Assessment performance</h2><p>{scoreValues.length ? `Best lesson scores average ${Math.round(scoreValues.reduce((a,b) => a+b,0)/scoreValues.length)}% across ${scoreValues.length} assessed lessons.` : 'Complete an assessment to see your scores.'}</p>
      <p>Course days measure completion. Proficiency is assessed separately.</p></section>
    <Proficiency plan={plan} settings={settings}/>
    <section className="panel study-focus progress-skills"><h2><Sparkles size={23} /> Skills practised</h2><p>Correct reading and grammar answers, written assessments passed, speaking and listening checks, and mastered words.</p>
      <div className="skill-garden">{['reading','writing','speaking','listening','grammar','vocabulary'].map((skill,index) => <div key={skill} className="skill-plant"><span className="skill-bloom" aria-hidden="true">{index % 2 ? '✦' : '✿'}</span><span>{skill[0].toUpperCase()+skill.slice(1)}</span><strong>{skills?.[skill] ?? '—'}</strong></div>)}</div>
    </section>
    <section className="panel study-focus progress-calendar"><div className="section-heading"><div><h2><CalendarDays size={23} /> Activity calendar</h2>
      <p>{new Intl.DateTimeFormat('en', {month:'long', year:'numeric', timeZone:'UTC'}).format(start)}</p></div>
      <div className="device-actions"><button className="button outline compact" aria-label="Previous month" onClick={() => changeMonth(-1)}>‹</button><button className="button outline compact" aria-label="Next month" onClick={() => changeMonth(1)}>›</button></div></div>
      <div className="study-calendar">
        {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => <strong key={day}>{day}</strong>)}
        {Array.from({length:start.getUTCDay()}, (_, index) => <span key={'gap'+index}/>)}
        {Array.from({length:count}, (_, index) => {
          const date = addDays(month + '-01',index);
          const state = finishedDates.has(date) ? 'complete' : incompleteDates.has(date) ? 'incomplete'
            : date < end && date >= first ? 'missed' : 'upcoming';
          return <span key={date} className={state} title={date+' · '+state} aria-label={date+' '+state}>{index+1}</span>;
        })}
      </div><div className="calendar-key">{['complete','incomplete','missed','upcoming'].map(state => <span className={state} key={state}>{state}</span>)}</div>
    </section>
  </div>;
}

type Evidence = {track:'en'|'hi';level:LearningPlan['start_level'];rank:number;met:boolean;listening:number;
  reading:number|null;grammar:number|null;vocabulary:number|null;writing:number|null;speaking:number|null};

function Proficiency({plan,settings}: {plan: LearningPlan; settings: () => void}) {
  const [data,setData] = useState<Evidence[] | null>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  async function assess() {
    setBusy(true); setError('');
    try { setData(await studyRpc<Evidence[]>('study_proficiency')); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not check assessed skills.'); }
    finally { setBusy(false); }
  }
  return <section className="panel study-focus progress-proficiency"><h2><Target size={23} /> Language proficiency</h2>
    <p>Check the skills you’ve demonstrated through writing, speaking, listening and personalized weekly assessments.</p>
    <button className="button outline" disabled={busy} onClick={() => void assess()}>{busy?'Checking skills…':'Evaluate my proficiency'}</button>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {data && (['en','hi'] as const).map(track => {
      const band = data.find(item => item.track===track && item.level===plan.target_level);
      if (!band) return null;
      const ordered = data.filter(item => item.track===track && item.rank>=levels.indexOf(plan.start_level)+1 && item.rank<=levels.indexOf(plan.target_level)+1);
      const firstMissing = ordered.findIndex(item => !item.met);
      const highest = (firstMissing < 0 ? ordered : ordered.slice(0,firstMissing)).at(-1);
      return <div key={track}>
        <h3>{track==='en'?'English':'हिन्दी'} · Target {band.level}</h3>
        <p>{highest ? 'Highest level demonstrated: '+highest.level : 'Keep building evidence across all six skills.'}</p>
        <div className="proficiency-bands">{(['reading','writing','speaking','listening','grammar','vocabulary'] as const).map(skill => <div key={skill}>
          <strong>{skill==='listening' ? Math.min(2,band.listening)+'/2' : band[skill]===null ? '—' : band[skill]+'%'}</strong><span>{skill[0].toUpperCase()+skill.slice(1)}</span>
        </div>)}</div>
        {highest?.level===plan.target_level && plan.target_level!==levels.at(-1) && <button className="text-button" onClick={settings}>Choose a higher target level</button>}
      </div>;
    })}
    {data && <small>For each level, demonstrate 80% in writing, speaking, reading, grammar and vocabulary, plus two listening checks. Reading, grammar and vocabulary need at least five graded questions each.</small>}
  </section>;
}

