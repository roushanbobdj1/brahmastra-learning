import {useLiveData} from './liveSync';
import { UiText } from './learnerLanguage';
import { useEffect,useState } from 'react';
import { ArrowRight,BookOpen,Check,ClipboardCheck,Flame,LockKeyhole,Medal,Newspaper,PenLine,RefreshCw,Sparkles,Star,Target,Trophy } from 'lucide-react';
import { PracticeQuestion, type PracticeResponse } from './PracticeQuestion';
import { beginWeakRevision, answerWeakRevision, type WeakRevision } from './levelPath';
import { studyRpc } from './study';
import { playSound } from './appSound';
import { message } from './ui';
import './learning-extras.css';

type Revision={key:string;source:'practice'|'quiz'|'news';day:string;prompt:string;language:string;options:string[]|null;solution:string|string[]|Record<string,string>;explanation:string;tip:string;reviewed:boolean};
const sources={practice:'Practice',quiz:'Daily Quiz',news:'Current Affairs'};
function solutionText(value:Revision['solution']){
 return typeof value==='string'?value:Array.isArray(value)?value.join(' '):Object.entries(value??{}).map(([a,b])=>a+' → '+b).join('\n');
}
export function MistakeCenter({levelPath=false}:{levelPath?:boolean}){
 const [items,setItems]=useState<Revision[]|null>(null),[error,setError]=useState(''),[version,setVersion]=useState(0);
 const [filter,setFilter]=useState<'pending'|'all'|'reviewed'>('pending'),[source,setSource]=useState<'all'|Revision['source']>('all'),[open,setOpen]=useState<string|null>(null);
 useEffect(()=>{let live=true;setError('');setItems(null);studyRpc<Revision[]>('study_revision_items').then(x=>{if(live)setItems(x);}).catch(e=>{if(live)setError(message(e));});return()=>{live=false;};},[version]);
 const shown=(items??[]).filter(i=>(source==='all'||source===i.source)&&(filter==='all'||i.reviewed===(filter==='reviewed')));
 const reviewed=(items??[]).filter(i=>i.reviewed).length;
 return <div className="learning-extras"><header className="extra-hero extra-peach"><div><span className="extra-kicker"><Sparkles size={16}/> <UiText text={"LEARN FROM MISTAKES"}/></span><h1><UiText text={"Mistake Revision Center"}/></h1><p><UiText text={"Review mistakes from completed practice and previous daily quiz and news editions. No timer, no rank pressure."}/></p></div><span className="extra-mascot"><BookOpen size={42}/></span></header>
  {levelPath&&<LevelWeakRevision/>}<section className="panel extra-panel"><div className="extra-head"><div><h2><UiText text={"My revision queue"}/></h2><p>{<UiText text={items?reviewed+' of '+items.length+' recent mistakes reviewed':'Loading saved mistakes…'}/>}</p></div><button className="button outline compact" onClick={()=>setVersion(v=>v+1)}><RefreshCw size={17}/> <UiText text={"Refresh"}/></button></div>{items&&items.length>0&&<progress value={reviewed} max={items.length} aria-label="Mistakes reviewed"/>}
  <div className="segments" role="group" aria-label="Revision status">{(['pending','reviewed','all'] as const).map(s=><button key={s} aria-pressed={filter===s} onClick={()=>{setFilter(s);setOpen(null);}}>{<UiText text={s==='pending'?'To review':s==='reviewed'?'Reviewed':'All'}/>}</button>)}</div><label><UiText text={"Activity"}/><select value={source} onChange={e=>{setSource(e.target.value as typeof source);setOpen(null);}}><option value="all"><UiText text={"All activities"}/></option>{Object.entries(sources).map(([id,label])=><option key={id} value={id}>{<UiText text={label}/>}</option>)}</select></label>
  {error&&<p className="inline-error" role="alert">{error}</p>}{items&&shown.length===0&&<div className="extra-empty"><Star size={35}/><strong>{<UiText text={filter==='pending'?'You’re all caught up!':'No mistakes in this view yet.'}/>}</strong><p><UiText text={"New mistakes appear after completed practice or when a daily ranked edition ends."}/></p></div>}
  {shown.map(i=><RevisionCard key={i.key} item={i} expanded={open===i.key} toggle={()=>setOpen(o=>o===i.key?null:i.key)} update={reviewed=>setItems(current=>current?.map(x=>x.key===i.key?{...x,reviewed}:x)??null)}/>)}
  <small><UiText text={"Shows up to 100 recent mistakes (last 30 finished practice attempts and 30 days of archived daily quiz/news). Today's shared answer keys are excluded. Reviewing does not alter your original grade."}/></small></section></div>;
}
function RevisionCard({item,expanded,toggle,update}:{item:Revision;expanded:boolean;toggle:()=>void;update:(reviewed:boolean)=>void}){
 const [chosen,setChosen]=useState<string|null>(null),[reveal,setReveal]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const answer=solutionText(item.solution),choices=Array.isArray(item.options)?item.options:[];
 const canChoose=typeof item.solution==='string'&&choices.includes(item.solution);
 async function mark(value:boolean){setBusy(true);setError('');try{await studyRpc('study_mark_revision',{revision_key:item.key,reviewed:value});update(value);playSound('correct');}catch(e){setError(message(e));}finally{setBusy(false);}}
 return <article className={'revision-item'+(item.reviewed?' reviewed':'')}><button type="button" className="revision-head" aria-expanded={expanded} onClick={()=>{setReveal(false);setChosen(null);toggle();}}><span><small>{<UiText text={sources[item.source]}/>} · {item.day}</small><strong lang={item.language}>{item.prompt}</strong></span>{item.reviewed?<Check size={22}/>:<ArrowRight size={21}/>}</button>
 {expanded&&<div className="revision-body">{canChoose?<div className="revision-options">{choices.map((c,i)=><button key={i} type="button" disabled={reveal} className={reveal&&c===answer?'correct':reveal&&c===chosen?'incorrect':''} onClick={()=>{setChosen(c);setReveal(true);playSound(c===answer?'correct':'wrong');}}>{c}</button>)}</div>:<p><UiText text={"Try to recall the answer before revealing it."}/></p>}
 {!reveal&&<button className="button outline compact" onClick={()=>setReveal(true)}><UiText text={"Reveal answer"}/></button>}
 {reveal&&<><div className="extra-feedback"><strong>{<UiText text={chosen===null?'Correct answer':chosen===answer?'Nice recall!':'Correct answer'}/>}</strong><p className="revision-answer" lang={item.language}>{answer}</p><p>{item.explanation}</p>{item.tip&&<small>{item.tip}</small>}</div><button className="button primary" disabled={busy} onClick={()=>void mark(true)}><Check size={17}/> {<UiText text={item.reviewed?'Reviewed':'Mark reviewed'}/>}</button></>}
 {item.reviewed&&<button className="text-button" disabled={busy} onClick={()=>void mark(false)}><UiText text={"Review again later"}/></button>}{error&&<small role="alert" className="inline-error">{error}</small>}</div>}</article>;
}
type Counts={practice:number;perfect_quiz:number;news:number;words:number;writing:number;revision:number};
const badges=[
 {key:'practice',goal:1,title:'First step',desc:'Pass your first practice step',icon:Target,tone:'purple'},
 {key:'practice',goal:10,title:'Path explorer',desc:'Pass 10 different steps',icon:Flame,tone:'peach'},
 {key:'practice',goal:50,title:'Learning hero',desc:'Pass 50 different steps',icon:Trophy,tone:'gold'},
 {key:'perfect_quiz',goal:1,title:'Quiz ace',desc:'Score 10/10 in a daily quiz',icon:ClipboardCheck,tone:'mint'},
 {key:'news',goal:7,title:'News explorer',desc:'Complete 7 news editions',icon:Newspaper,tone:'blue'},
 {key:'words',goal:10,title:'Word wizard',desc:'Pass 10 word course levels',icon:BookOpen,tone:'purple'},
 {key:'writing',goal:5,title:'Writing star',desc:'Pass 5 writing levels',icon:PenLine,tone:'peach'},
 {key:'revision',goal:10,title:'Comeback kid',desc:'Review 10 different mistakes',icon:RefreshCw,tone:'mint'},
] as const;
export function Achievements({levelPath=false}:{levelPath?:boolean}){
 const {own}=useLiveData();
 const [counts,setCounts]=useState<Counts|null>(null),[error,setError]=useState(''),[version,setVersion]=useState(0);
 useEffect(()=>{let live=true;setError('');studyRpc<Counts>('study_achievement_counts').then(x=>{if(live)setCounts(x);}).catch(e=>{if(live)setError(message(e));});return()=>{live=false;};},[version,own]);
 const earned=counts?badges.filter(b=>counts[b.key]>=b.goal).length:null;
 return <div className="learning-extras"><header className="extra-hero extra-gold"><div><span className="extra-kicker"><Sparkles size={16}/> <UiText text={"CELEBRATE YOUR LEARNING"}/></span><h1><UiText text={"Achievement collection"}/></h1><p><UiText text={"Earn colourful badges by practising, revising and improving. Your achievements are personal, not leaderboard points."}/></p></div><span className="extra-mascot"><Trophy size={42}/></span></header><section className="panel extra-panel"><div className="extra-head"><div><h2>{<UiText text={earned===null?'Your badges':earned+' / '+badges.length+' badges earned'}/>}</h2><p><UiText text={"Every milestone matters."}/></p></div><button className="button outline compact" onClick={()=>setVersion(v=>v+1)}><RefreshCw size={17}/> <UiText text={"Refresh"}/></button></div>{error&&<p role="alert" className="inline-error">{error}</p>}{counts&&<><progress value={earned??0} max={badges.length} aria-label="Achievements earned"/><div className="achievement-grid">{badges.map(b=>{const count=counts[b.key],done=count>=b.goal,Icon=b.icon;return <article key={b.title} className={'achievement '+b.tone+(done?' earned':' locked')}><div className="achievement-icon"><Icon size={33} strokeWidth={2.5}/><span>{done?<Medal size={17}/>:<LockKeyhole size={15}/>}</span></div><h3><UiText text={b.title}/></h3><p><UiText text={levelPath&&b.key==='practice'?b.desc.replace(/steps/g,'levels').replace(/step/g,'level'):b.desc}/></p><progress value={Math.min(count,b.goal)} max={b.goal} aria-label={b.title+' progress'}/><strong>{<UiText text={done?'Earned':count+'/'+b.goal}/>}</strong></article>;})}</div></>}<small><UiText text={"Badges reflect current saved progress. Revision badges count marked reviews, not verified test scores."}/></small></section></div>;
}

function LevelWeakRevision(){
 const [revision,setRevision]=useState<WeakRevision|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[empty,setEmpty]=useState(false);
 async function start(){if(busy)return;setBusy(true);setError('');try{const next=await beginWeakRevision();setRevision(next);setEmpty(!next);}catch(e){setError(message(e));}finally{setBusy(false);}}
 async function answer(value:PracticeResponse){if(!revision||busy)return;setBusy(true);setError('');try{const feedback=await answerWeakRevision(revision.id,value);setRevision({...revision,feedback});playSound(feedback.correct?'correct':'wrong');}catch(e){setError(message(e));}finally{setBusy(false);}}
 return <section className="panel extra-panel"><h2><UiText text="Level weak-topic revision"/></h2>{revision?<PracticeQuestion key={revision.id} item={revision.item} index={0} total={1} answered={revision.feedback?1:0} context="Level revision" feedback={revision.feedback??undefined} busy={busy} error={error} check={answer} next={()=>void start()}/>:<><p><UiText text={empty?'No weak topics available yet.':'Practise questions from your weak topics.'}/></p><button className="button primary" disabled={busy} onClick={()=>void start()}><UiText text="Start revision"/></button>{error&&<p role="alert">{error}</p>}</>}</section>
}
