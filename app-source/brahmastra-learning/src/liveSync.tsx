import {createContext,useContext,useEffect,useId,useState,type ReactNode} from 'react';
import {supabase} from './api';
import {studyRpc} from './study';
import {UiText} from './learnerLanguage';
import {invalidatePublishedVocabulary} from './vocabularyCache';
import './live-sync.css';
type Mode='learner'|'admin'|'rank';
type Status='connecting'|'connected'|'reconnecting';
type Counters={own:number;content:number;admin:number;rank:number};
type LiveState=Counters&{status:Status};
const initial:LiveState={own:0,content:0,admin:0,rank:0,status:'connecting'};
const Context=createContext<LiveState>(initial);
// The narrow signal only invalidates data; existing RLS/RPCs fetch authorized snapshots.
function useSignalFeed(mode:Mode,userId:string|null){
 const uid=useId();
 const [state,setState]=useState<LiveState>(initial);
 useEffect(()=>{
  const client=supabase;if(!client)return;
  let alive=true,connected=false,everConnected=false,timer:number|undefined;
  const pending=new Set<keyof Counters>();
  const delay=mode==='learner'?1600:5000;
  function flush(){
   timer=undefined;
   if(!alive||document.hidden||!navigator.onLine||!pending.size)return;
   const keys=[...pending];pending.clear();
   setState(s=>{const next={...s};for(const key of keys)next[key]++;return next;});
  }
  function queue(key:keyof Counters,jitter=0){
   pending.add(key);
   if(timer===undefined&&!document.hidden&&navigator.onLine)timer=window.setTimeout(flush,delay+Math.random()*jitter);
  }
  function catchUp(clearVocabulary=false){
   if(mode==='admin')queue('admin',8000);
   else if(mode==='rank')queue('rank',8000);
   else{if(clearVocabulary)invalidatePublishedVocabulary();queue('own',8000);queue('content');}
  }
  const channel=client.channel('brahmastra-live-'+mode+'-'+uid);
  const filters=mode==='admin'?[undefined]:mode==='rank'?['scope=eq.rank']:['owner_id=eq.'+userId,'scope=eq.content'];
  for(const filter of filters){
   for(const event of ['INSERT','UPDATE'] as const){
    channel.on('postgres_changes',{event,schema:'public',table:'app_live_signals',...(filter?{filter}:{})},payload=>{
     if(!alive)return;
     const row=payload.new as {scope?:string;owner_id?:string;kind?:string};
     if(mode==='admin'){if(row.scope==='learner'||row.scope==='admin'||row.scope==='content')queue('admin');}
     else if(mode==='rank'){if(row.scope==='rank')queue('rank');}
     else if(row.scope==='learner'&&row.owner_id===userId)queue('own');
     else if(row.scope==='content'){if(row.kind==='vocabulary')invalidatePublishedVocabulary();queue('content',5000);}
    });
   }
  }
  channel.subscribe(status=>{
   if(!alive)return;
   if(status==='SUBSCRIBED'){connected=true;setState(s=>({...s,status:'connected'}));if(everConnected)catchUp(true);everConnected=true;}
   else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){connected=false;setState(s=>({...s,status:'reconnecting'}));}
  });
  const visible=()=>{if(!document.hidden&&navigator.onLine)catchUp();};
  const online=()=>{if(!document.hidden)catchUp(true);};
  document.addEventListener('visibilitychange',visible);window.addEventListener('online',online);
  const fallback=window.setInterval(()=>{if(!connected&&!document.hidden&&navigator.onLine)catchUp(mode==='learner');},90000+Math.random()*30000);
  return()=>{alive=false;if(timer!==undefined)clearTimeout(timer);clearInterval(fallback);document.removeEventListener('visibilitychange',visible);window.removeEventListener('online',online);void client.removeChannel(channel);};
 },[mode,userId,uid]);
 return state;
}
export function LiveDataProvider({userId,admin,children}:{userId:string;admin:boolean;children:ReactNode}){
 const state=useSignalFeed(admin?'admin':'learner',userId);
 return <Context.Provider value={state}>{children}</Context.Provider>;
}
export const useLiveData=()=>useContext(Context);
export const useRankingLive=()=>useSignalFeed('rank',null).rank;
export function LiveConnection(){
 const {status}=useLiveData();
 const text=status==='connected'?'Live connection':status==='connecting'?'Connecting':'Reconnecting';
 return <div className={'live-connection live-'+status} title={text} aria-label={text}><i aria-hidden="true"/><span><UiText text={text}/></span></div>;
}
export function useLearnerPresence(enabled:boolean){
 useEffect(()=>{
  if(!enabled||!supabase)return;
  let live=true,pending=false,last=0;
  const ping=async()=>{
   if(!live||pending||document.hidden||!navigator.onLine||Date.now()-last<90000)return;
   pending=true;try{await studyRpc('app_presence_heartbeat');last=Date.now();}catch{/* Advisory presence must not interrupt study. */}finally{pending=false;}
  };
  void ping();const timer=window.setInterval(()=>void ping(),120000+Math.random()*30000);
  const resume=()=>{void ping();};document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
  return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
 },[enabled]);
}
export function useOnlineLearnerCount(){
 const [count,setCount]=useState<number|null>(null);
 useEffect(()=>{
  let live=true,pending=false;
  async function read(){
   if(!live||pending||document.hidden||!navigator.onLine)return;
   pending=true;try{const value=await studyRpc<number>('admin_online_learners');if(live)setCount(typeof value==='number'?value:null);}
   catch{if(live)setCount(null);}finally{pending=false;}
  }
  void read();const timer=window.setInterval(()=>void read(),60000);
  const visible=()=>{void read();};document.addEventListener('visibilitychange',visible);window.addEventListener('online',visible);
  return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',visible);window.removeEventListener('online',visible);};
 },[]);
 return count;
}
