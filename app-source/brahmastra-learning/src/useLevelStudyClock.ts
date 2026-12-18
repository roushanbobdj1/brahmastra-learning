import { useEffect } from 'react';
import { pingLevelStudy } from './levelPath';
// Foreground, recently interacted learning screens only. Server measures elapsed time.
export function useLevelStudyClock(enabled:boolean,owner:string){
 useEffect(()=>{
  if(!enabled)return;
  let token=crypto.randomUUID(),lastInteraction=Date.now(),inFlight=false,lastSent=0;
  const reset=()=>{token=crypto.randomUUID();lastSent=0;};
  const active=()=>!document.hidden&&navigator.onLine&&Date.now()-lastInteraction<=90000;
  const ping=async()=>{if(!active()||inFlight)return;inFlight=true;lastSent=Date.now();try{await pingLevelStudy(token);}catch{/* no credit claimed for unavailable server */}finally{inFlight=false;}};
  const interact=()=>{if(Date.now()-lastInteraction>90000)reset();lastInteraction=Date.now();if(!lastSent)void ping();};
  const visibility=()=>{reset();if(!document.hidden){lastInteraction=Date.now();void ping();}};
  const offline=()=>reset();
  const interval=window.setInterval(()=>{if(active())void ping();else reset();},30000);
  const events=['pointerdown','keydown','touchstart','scroll'] as const;
  for(const event of events)window.addEventListener(event,interact,{passive:true});
  document.addEventListener('visibilitychange',visibility);window.addEventListener('offline',offline);window.addEventListener('online',visibility);
  void ping();
  return()=>{clearInterval(interval);for(const event of events)window.removeEventListener(event,interact);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('offline',offline);window.removeEventListener('online',visibility);};
 },[enabled,owner]);
}
