import { useEffect,useState } from 'react';
import { getLevelStudyTime,type LevelStudyTime } from './levelPath';
import { UiText, useUiText } from './learnerLanguage';
import { ArrowRight, BookOpen, Flame, Trophy, Target } from 'lucide-react';
import type { LevelDashboardData } from './levelPath';
import type { LearningPlan } from './types';
import type { Word } from './journey';
import './dashboard.css';
const shortcuts=[['quiz','Daily Quiz'],['current-affairs','Current Affairs'],['words','Daily Words'],['knowledge','GK & Skills'],['writing','Application Writing'],['revision','Mistake Center'],['achievements','Achievements'],['games','Games'],['math','Math Speed Lab'],['offline','Offline & Downloads'],['leaderboard','Leaderboard']] as const;
type Destination='practice'|'progress'|typeof shortcuts[number][0];
function LevelStats({data}:{data:LevelDashboardData}){
 const t=useUiText();
 const o=data.overview;
 return <section className="panel"><h2><UiText text="Your learning progress"/></h2><p><UiText text={o.category}/> · <UiText text="Level"/> {o.level}</p><progress max={500} value={Math.min(500,Math.max(0,o.level-1))} aria-label={t('Curriculum progress')}/><p>{Math.min(500,Math.max(0,o.level-1))}/500 <UiText text="levels before your current level (including migrated progress)"/></p><p><UiText text="Levels passed in the new system"/>: {o.stats.passed} · <UiText text="Accuracy"/>: {o.stats.accuracy==null?'—':o.stats.accuracy+'%'}</p><p><Flame size={18}/> {data.streak} <UiText text="day streak"/></p></section>;
}
export function LevelHome({plan,data,vocabulary,navigate}:{plan:LearningPlan;data:LevelDashboardData;vocabulary:Word[];navigate:(section:Destination)=>void}){
 const o=data.overview,word=vocabulary[0];
 return <div className="learning-extras"><section className="panel study-focus"><h1><UiText text="Welcome"/>, {plan.display_name}!</h1><p><UiText text={o.category}/> · <UiText text="Level"/> {o.level}{o.masterPlus&&<> · <UiText text="Master Plus"/></>}</p>{o.ownerDraftRelease&&<small><UiText text="Owner draft edition · independent content review pending"/></small>}<h2><UiText text="Today’s learning"/></h2><p><Target size={18}/> {data.passedToday} <UiText text="levels passed today"/> · {data.answeredToday} <UiText text="answers in today’s attempts"/></p><p>{o.attemptSize??20} <UiText text="questions per attempt"/> · 80% <UiText text="to pass"/></p><button className="button primary" onClick={()=>navigate('practice')}><UiText text={o.attempt&&!o.attempt.finished?'Continue level':'Start practice'}/> <ArrowRight size={18}/></button></section><LevelGoal plan={plan}/><LevelStats data={data}/><button className="button outline" onClick={()=>navigate('progress')}><Trophy size={18}/> <UiText text="View progress"/></button>{word&&<section className="panel"><h2><BookOpen size={18}/> <UiText text="Word spotlight"/></h2>{plan.language!=='hi'&&<strong>{word.en}</strong>}{plan.language!=='en'&&<p>{word.hi}</p>}<button className="button outline" onClick={()=>navigate('words')}><UiText text="Daily Words"/></button></section>}<section className="panel"><h2><UiText text="Explore learning"/></h2><div className="achievement-grid">{shortcuts.map(([id,label])=><button className="button outline" key={id} onClick={()=>navigate(id)}><UiText text={label}/></button>)}</div></section></div>;
}
export function LevelProgress({data,navigate,openWeekly}:{data:LevelDashboardData;navigate:(section:'practice')=>void;openWeekly:()=>void}){
 return <div className="learning-extras"><LevelStats data={data}/><section className="panel"><h2><UiText text="Weekly test"/></h2><p><UiText text="Complete enough levels this week to unlock 30 questions from those levels."/></p><button className="button primary" onClick={openWeekly}><UiText text="Open weekly test"/></button></section><section className="panel"><h2><UiText text="Recent level attempts"/></h2>{!data.history.length?<p><UiText text="No completed level attempts yet."/></p>:<div>{data.history.map(row=><article key={row.id} className="revision-item"><strong><UiText text="Level"/> {row.level} · {row.score}/{row.total}</strong><p>{row.day} · {row.language.toUpperCase()} · <UiText text={row.passed?'Passed':'Retry required'}/></p></article>)}</div>}<button className="button primary" onClick={()=>navigate('practice')}><UiText text="Continue learning"/> <ArrowRight size={18}/></button></section></div>;
}

function LevelGoal({plan}:{plan:LearningPlan}){
 const t=useUiText();
 const [time,setTime]=useState<LevelStudyTime|null>(null),[error,setError]=useState(false);
 useEffect(()=>{let active=true;getLevelStudyTime().then(v=>{if(active)setTime(v);}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[]);
 const minutes=Math.floor((time?.secondsToday??0)/60);
 return <section className="panel"><h2><UiText text="Today's study target"/></h2>{time?<><p><strong>{minutes}/{plan.minutes} <UiText text="minutes"/></strong></p><progress max={plan.minutes} value={Math.min(minutes,plan.minutes)} aria-label={t('Daily active study minutes')}/><p>{Math.max(0,plan.target_days-time.passedDays)} / {plan.target_days} <UiText text="goal days remaining"/></p><small><UiText text="Goal days decrease only on days with a passed level. Minutes measure active online study; offline time is not counted."/></small></>:<p role="status">{t(error?'Study time unavailable. Reopen Home to retry.':'Loading study time…')}</p>}</section>
}
