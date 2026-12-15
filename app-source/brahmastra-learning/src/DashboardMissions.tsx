import {useLiveData} from './liveSync';
import { UiText } from './learnerLanguage';
import { useEffect,useMemo,useState } from 'react';
import { ArrowRight,BookOpen,Check,ClipboardCheck,Newspaper,RefreshCw,Sparkles,Target,Trophy,X } from 'lucide-react';
import { studyRpc } from './study';
import { wordChoices } from './gameLogic';
import { playSound } from './appSound';
import type { Word } from './journey';

type Status={day:string;quiz_done:boolean;quiz_ready:boolean;news_ready:boolean;news_answered:number};
type MissionRoute='practice'|'quiz'|'current-affairs';
export function DailyMissions({today,practiceDone,navigate}:{today:string;practiceDone:boolean;navigate:(section:MissionRoute)=>void}){
  const [status,setStatus]=useState<Status|null>(null);
  const [loading,setLoading]=useState(true);
  const [failed,setFailed]=useState(false);
  const [revision,setRevision]=useState(0);
  const {own,content}=useLiveData();
  useEffect(()=>{
    let live=true;let request=0;
    async function load(){
      const id=++request;setLoading(true);setFailed(false);
      try{const result=await studyRpc<Status>('study_daily_missions');if(live&&id===request)setStatus(result);}
      catch{if(live&&id===request){setStatus(null);setFailed(true);}}
      finally{if(live&&id===request)setLoading(false);}
    }
    const visible=()=>{if(!document.hidden)void load();};
    void load();document.addEventListener('visibilitychange',visible);window.addEventListener('online',visible);
    return()=>{live=false;document.removeEventListener('visibilitychange',visible);window.removeEventListener('online',visible);};
  },[today,revision,own,content]);
  const newsDone=!!status?.news_ready&&status.news_answered>=10;
  const complete=Number(practiceDone)+Number(!!status?.quiz_done)+Number(newsDone);
  const missions=[
    {id:'practice' as const,icon:Target,title:'Daily practice',desc:'Build your core language skills',tone:'lavender',done:practiceDone,detail:practiceDone?'Completed':'Continue your learning path',action:practiceDone?'Review':'Practise'},
    {id:'current-affairs' as const,icon:Newspaper,title:'News challenge',desc:'10 current affairs questions',tone:'peach',done:newsDone,detail:!status?(loading?'Checking…':'Status unavailable'):status.news_ready?status.news_answered+'/10 answered':'News is preparing',action:newsDone?'Review':status?.news_answered?'Resume':'Explore'},
    {id:'quiz' as const,icon:ClipboardCheck,title:'Daily Quiz',desc:'Language, GK & everyday skills',tone:'mint',done:!!status?.quiz_done,detail:!status?(loading?'Checking…':'Status unavailable'):status.quiz_done?'Completed':status.quiz_ready?'10 questions ready':'Open to check availability',action:status?.quiz_done?'Review':'Take quiz'}
  ];
  return <section className="mission-board" aria-labelledby="mission-title">
    <header className="mission-head"><div><span className="mission-eyebrow"><Sparkles size={15}/> <UiText text={"YOUR DAILY ADVENTURE"}/></span><h2 id="mission-title"><UiText text={"Today’s missions"}/></h2><p><UiText text={"One step at a time. News and quiz are optional daily challenges."}/></p></div><button type="button" className="mission-refresh" aria-label="Refresh mission progress" disabled={loading} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={19}/></button></header>
    <div className={'mission-meter'+(status&&complete===3?' mission-all-done':'')}><span className="mission-meter-icon"><Trophy size={24}/></span><div className="mission-meter-copy"><strong>{<UiText text={status?complete+'/3 missions complete':loading?'Checking today’s missions…':'Practice status available'}/>}</strong><small>{<UiText text={status&&complete===3?'Amazing! You finished today’s adventure.':status?'Every completed activity is a small win.':practiceDone?'Daily practice completed.':'Your practice path is ready.'}/>}</small>{status&&<progress value={complete} max={3} aria-label="Daily missions completed"/>}</div></div>
    {failed&&<p className="mission-note" role="status"><UiText text={"Could not refresh quiz and news status. You can still open each activity."}/></p>}
    <div className="mission-cards">{missions.map(({id,icon:Icon,title,desc,tone,done,detail,action})=><button type="button" key={id} onClick={()=>navigate(id)} className={'mission-card mission-'+tone+(done?' done':'')}><span className="mission-icon"><Icon size={27} strokeWidth={2.3}/>{done&&<span className="mission-check"><Check size={13} strokeWidth={3}/></span>}</span><span className="mission-card-copy"><strong>{<UiText text={title}/>}</strong><small>{<UiText text={desc}/>}</small><span className="mission-state">{done&&<Check size={13}/>} {<UiText text={detail}/>}</span></span><span className="mission-action">{<UiText text={action}/>}<ArrowRight size={16}/></span></button>)}</div>
    {status&&<small className="mission-note"><UiText text={"Daily quiz and news:"}/> {status.day} (IST). Practice follows your learning schedule.</small>}
  </section>;
}

export function wordForDay(bank:Word[],day:string){
  const usable=[...new Map(bank.filter(w=>w.id&&w.en.trim()&&w.hi.trim()&&w.example.trim()).map(w=>[w.id,w])).values()].sort((a,b)=>a.id.localeCompare(b.id));
  if(usable.length<2)return null;
  const seed=Array.from(day).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0);
  const word=usable[seed%usable.length],choices=wordChoices(word,usable,'en',seed,4);
  return choices.length>=2?{word,choices}:null;
}
export function DashboardWord({vocabulary,today,onWords}:{vocabulary:Word[];today:string;onWords:()=>void}){
  const item=useMemo(()=>wordForDay(vocabulary,today),[vocabulary,today]);
  return item?<WordChallenge key={today+':'+item.word.id} {...item} onWords={onWords}/>:null;
}
function WordChallenge({word,choices,onWords}:{word:Word;choices:Word[];onWords:()=>void}){
  const [selected,setSelected]=useState<string|null>(null);
  return <section className="dashboard-word" aria-labelledby="dashboard-word-title"><div className="word-spotlight"><span className="mission-eyebrow"><Sparkles size={15}/> <UiText text={"QUICK BRAIN BOOST"}/></span><h2 id="dashboard-word-title"><UiText text={"Word of the day"}/></h2><div className="spotlight-word"><span>Aa</span><div><strong>{word.en}</strong><small>{<UiText text={word.level}/>}</small></div></div><p><UiText text={"Can you pick the Hindi meaning?"}/></p><div className="spotlight-example"><BookOpen size={18}/><span>{word.example}</span></div></div>
    <div className="word-mini"><span className="word-mini-label"><UiText text={"CHOOSE THE MEANING"}/></span><div className="word-mini-options">{choices.map(w=><button type="button" disabled={selected!==null} className={selected!==null&&w.id===word.id?'correct':selected===w.id?'incorrect':''} key={w.id} onClick={()=>{setSelected(w.id);playSound(w.id===word.id?'correct':'wrong');}}><span lang="hi">{w.hi}</span>{selected!==null&&w.id===word.id?<Check size={18}/>:selected===w.id?<X size={18}/>:null}</button>)}</div>{selected!==null&&<div className="word-mini-feedback" role="status"><strong>{<UiText text={selected===word.id?'Brilliant!':'Now you know!'}/>}</strong> {word.en} = <span lang="hi">{word.hi}</span></div>}<button type="button" className="text-button" onClick={onWords}><UiText text={"Explore more words"}/> <ArrowRight size={17}/></button><small><UiText text={"Bonus practice · does not change your rank"}/></small></div></section>;
}
