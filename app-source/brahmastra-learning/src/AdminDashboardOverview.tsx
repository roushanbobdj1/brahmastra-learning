import {useEffect,useState} from 'react';
import {studyRpc} from './study';
import {useOnlineLearnerCount} from './liveSync';
import {Activity,ArrowRight,BookOpen,CalendarDays,CheckCircle2,Clock3,FileText,Layers3,ListChecks,Sparkles,Users} from 'lucide-react';
import type {Overview} from './adminApi';
export type StudioTab='overview'|'question'|'practice'|'article'|'automation'|'users';
export type Edition={quiz:number;words:number;knowledge:number};
export type StudyHealth={students:number;active:number;study_days:number;study_hours:number;quiz_editions:number;word_editions:number;knowledge_editions:number;today:Edition|null;tomorrow:Edition|null};
const fmt=(n:number|null|undefined)=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('en-IN',{maximumFractionDigits:2}):'—';
const stamp=(s:string)=>{const d=new Date(s);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(d):'—';};
const labels:Record<string,string>={en:'English',hi:'Hindi',gk:'General knowledge',current:'Current affairs',skill:'Life skills'};
const subject=(s:string)=>labels[s]??s;
const colors=['#7353c8','#2d8c79','#c28b38','#4c82ba','#ad648e'];
function Status({label,tone='neutral'}:{label:string;tone?:'good'|'warn'|'bad'|'neutral'}){return <span className={'console-status status-'+tone}><i aria-hidden="true"/>{label}</span>;}
function EditionCard({title,edition}:{title:string;edition:Edition|null|undefined}){
 const ready=!!edition&&edition.quiz>=10&&edition.words>=10&&edition.knowledge>0;
 return <article className="console-edition"><div className="console-edition-head"><strong>{title}</strong><Status label={!edition?'No edition returned':ready?'Content available':'Incomplete'} tone={!edition?'neutral':ready?'good':'warn'}/></div>
 <div className="console-edition-grid">{[{label:'Quiz questions',value:edition?.quiz,target:10},{label:'Words',value:edition?.words,target:10},{label:'GK & skills topics',value:edition?.knowledge,target:null}].map(x=><div key={x.label}><small>{x.label}</small><strong>{fmt(x.value)}{x.target!==null&&<small> / {x.target}</small>}</strong>{x.target!==null&&typeof x.value==='number'&&<progress aria-label={title+' '+x.label} value={Math.min(x.value,x.target)} max={x.target}/>}</div>)}</div></article>;
}
type BackendHealth={sampled_at:string;connection_count:number;connection_limit:number;active_queries:number;slow_queries:number;practice_mean_ms:number|null;practice_calls:number|null;warnings:string[]};
function BackendHealthPanel(){
 const [sample,setSample]=useState<BackendHealth|null>(null);
 const [unavailable,setUnavailable]=useState(false);
 useEffect(()=>{
  let alive=true,pending=false;
  async function refresh(){
   if(!alive||pending||document.hidden||!navigator.onLine)return;
   pending=true;
   try{const value=await studyRpc<BackendHealth|null>('admin_backend_health');if(alive){setSample(value);setUnavailable(false);}}
   catch{if(alive)setUnavailable(true);}finally{pending=false;}
  }
  void refresh();const timer=window.setInterval(()=>void refresh(),60000);
  const resume=()=>void refresh();document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
  return()=>{alive=false;clearInterval(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
 },[]);
 const stale=sample&&Date.now()-new Date(sample.sampled_at).getTime()>600000;
 return <section className="console-panel"><div className="console-heading"><div><h2>Backend health</h2><p>Database snapshot every 5 minutes.</p></div><Status label={unavailable?'Unavailable':!sample?'Awaiting sample':stale?'Stale sample':sample.warnings.length?'Warning':'No threshold exceeded'} tone={unavailable||stale||sample?.warnings.length?'warn':sample?'good':'neutral'}/></div>
 {sample&&<><div className="console-history-grid">{[{label:'Database connections',value:fmt(sample.connection_count)+' / '+fmt(sample.connection_limit)},{label:'Active queries',value:fmt(sample.active_queries)},{label:'Queries running >2s',value:fmt(sample.slow_queries)},{label:'Mean practice SQL time',value:sample.practice_mean_ms===null?'—':fmt(sample.practice_mean_ms)+' ms'}].map(x=><div key={x.label}><strong>{x.value}</strong><small>{x.label}</small></div>)}</div>
 <small>Sample: {stamp(sample.sampled_at)} IST · SQL mean since statistics reset (not API p95)</small>
 {sample.warnings.map(w=><div className="console-attention" key={w}><Activity size={16}/>{w}</div>)}</>}
 <p><a href="https://supabase.com/dashboard/project/qeedwvuunpunuocjhiyz" target="_blank" rel="noreferrer">Provider dashboard: CPU, memory, API errors and latency <ArrowRight size={14}/></a></p></section>;
}
export function AdminDashboardOverview({overview,health,vocabularyCount,open}:{overview:Overview|null;health:StudyHealth|null;vocabularyCount:number|null;open:(tab:StudioTab,filter?:string)=>void}){
 const online=useOnlineLearnerCount();
 const coverage=overview?.coverage??[], totals=new Map<string,number>();
 for(const c of coverage)totals.set(c.kind,(totals.get(c.kind)??0)+c.total);
 const subjects=[...totals].sort((a,b)=>b[1]-a[1]),highest=Math.max(1,...subjects.map(x=>x[1]));
 const topics=[...coverage].sort((a,b)=>b.total-a.total||a.topic.localeCompare(b.topic));
 const auto=overview?.settings,latest=overview?.runs.find(r=>r.scope==='scheduled'),retry=overview?.runs.find(r=>r.scope==='refill');
 const metrics=[{label:'Online learners',value:online,detail:'Unique learners seen in last 5 min · updates every 60s',Icon:Activity,tone:'mint'},{label:'Enrolled learners',value:health?.students,detail:'Saved learning plans',Icon:Users,tone:'violet'},{label:'Active learners',value:health?.active,detail:'Practice activity · last 7 days',Icon:Activity,tone:'mint'},{label:'Passed study days',value:health?.study_days,detail:'Distinct learner-days with a pass',Icon:CalendarDays,tone:'blue'},{label:'Estimated study hours',value:health?.study_hours,detail:'Estimated from answered questions',Icon:Clock3,tone:'gold'}];
 const resources=[{label:'Published quiz questions',value:overview?.questions,Icon:ListChecks,tab:'question' as const},{label:'Published content entries',value:overview?.published,Icon:FileText,tab:'article' as const},{label:'Published vocabulary',value:vocabularyCount,Icon:BookOpen,tab:null},{label:'Drafts awaiting review',value:overview?.drafts,Icon:Layers3,tab:null}];
 return <div className="console-overview">
 <section className="console-metric-section"><div className="console-heading"><div><h2>Learning activity</h2><p>Recorded practice activity, not a live online-user count.</p></div><span className="console-period"><CalendarDays size={14}/> 7-day activity · IST</span></div>
 <div className="console-kpi-grid">{metrics.map(({label,value,detail,Icon,tone})=><article className={'console-kpi'+(label==='Online learners'?' console-kpi-online':'')} key={label}><div><span className={'console-metric-icon tone-'+tone}><Icon size={19}/></span><span>{label}</span></div><strong>{fmt(value)}</strong><small>{detail}</small></article>)}</div></section>
 <BackendHealthPanel/>
 <div className="console-two-col">
 <section className="console-panel"><div className="console-heading"><div><h2>Content inventory</h2><p>Published material and review queue.</p></div><Layers3 size={20}/></div><div className="console-resources">{resources.map(({label,value,Icon,tab})=><div key={label}><span className="console-small-icon"><Icon size={17}/></span><span>{label}</span><strong>{fmt(value)}</strong>{tab&&<button className="console-icon-button" type="button" aria-label={'Open '+label} onClick={()=>open(tab)}><ArrowRight size={17}/></button>}</div>)}</div></section>
 <section className="console-panel"><div className="console-heading"><div><h2>Question coverage</h2><p>Published question counts by subject.</p></div><ListChecks size={20}/></div>
 {subjects.length?<div className="console-chart" role="group" aria-label="Published questions by subject">{subjects.map(([kind,count],i)=><div className="console-bar" key={kind}><div><span>{subject(kind)}</span><strong>{fmt(count)}</strong></div><div className="console-bar-track" aria-hidden="true"><i style={{width:(count/highest*100)+'%',background:colors[i%colors.length]}}/></div></div>)}</div>:<p>{overview?'No coverage rows yet.':'Coverage unavailable.'}</p>}
 {topics.length>0&&<details className="console-topics"><summary>View all {topics.length} topic rows</summary><div className="studio-coverage">{topics.map((c,i)=><div key={c.kind+':'+c.topic+':'+i}><span>{subject(c.kind)} · {c.topic}</span><strong>{fmt(c.total)}</strong></div>)}</div></details>}
 <button className="console-link" onClick={()=>open('question')}>Manage question bank <ArrowRight size={15}/></button></section>
 </div>
 <section className="console-panel"><div className="console-heading"><div><h2>Publishing &amp; automation</h2><p>Check today's and tomorrow's shared content editions.</p></div><button className="button outline compact" onClick={()=>open('automation')}>Manage automation <ArrowRight size={15}/></button></div>
 <div className="console-two-col"><EditionCard title="Today (IST)" edition={health?.today}/><EditionCard title="Tomorrow (IST)" edition={health?.tomorrow}/></div>
 <div className="console-automation-grid"><div><small>Daily generation</small><Status label={auto?(auto.enabled?'Schedule enabled':'Schedule disabled'):'Unavailable'} tone={auto?(auto.enabled?'good':'warn'):'neutral'}/></div><div><small>Automatic language publishing</small><Status label={auto?(auto.auto_language?'Enabled':'Manual review'):'Unavailable'} tone={auto?.auto_language?'good':'neutral'}/></div><div><small>Configured time</small><strong>{auto?.run_time?auto.run_time.slice(0,5)+' IST':'—'}</strong></div><div><small>Latest scheduled run</small><Status label={latest?latest.status+' · '+fmt(latest.count)+' items':'No run recorded'} tone={latest?.status==='failed'?'bad':latest?.status==='completed'?'good':'neutral'}/></div></div>
 {latest&&<small>Last scheduled run: {stamp(latest.started_at)} IST{retry?' · Latest refill: '+retry.status+' · '+stamp(retry.started_at):''}</small>}
 {auto&&(!auto.enabled||latest?.status==='failed')&&<div className="console-attention"><Sparkles size={16}/>{!auto.enabled?'Scheduled generation is disabled. Review the automation settings if this is unexpected.':'The latest scheduled run failed. Inspect generation history and Gemini quotas.'}</div>}</section>
 <div className="console-two-col">
 <section className="console-panel"><div className="console-heading"><div><h2>Recent generation</h2><p>Latest recorded content publishing jobs.</p></div><Clock3 size={20}/></div>
 {overview?.runs.length?<div className="console-runs">{overview.runs.slice(0,6).map(r=><div key={r.id}><span className="console-small-icon">{r.status==='completed'?<CheckCircle2 size={17}/>:<Clock3 size={17}/>}</span><div><strong>{r.scope}</strong><small>{stamp(r.started_at)} · {fmt(r.count)} items</small></div><Status label={r.status} tone={r.status==='completed'?'good':r.status==='failed'?'bad':'neutral'}/></div>)}</div>:<p>{overview?'No generation runs yet.':'Run history unavailable.'}</p>}
 <button className="console-link" onClick={()=>open('automation')}>Full generation history <ArrowRight size={15}/></button></section>
 <section className="console-panel"><div className="console-heading"><div><h2>Shared edition history</h2><p>Count of recorded shared content editions.</p></div><BookOpen size={20}/></div><div className="console-history-grid">{[{label:'Quiz',value:health?.quiz_editions},{label:'Words',value:health?.word_editions},{label:'GK & skills',value:health?.knowledge_editions}].map(x=><div key={x.label}><strong>{fmt(x.value)}</strong><small>{x.label}</small></div>)}</div><div className="console-shortcuts"><button className="console-link" onClick={()=>open('practice')}>Inspect 150-step practice bank <ArrowRight size={15}/></button><button className="console-link" onClick={()=>open('users')}>View users &amp; admins <ArrowRight size={15}/></button></div></section>
 </div></div>;
}
