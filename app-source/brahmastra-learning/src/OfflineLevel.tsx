import {useEffect,useRef,useState} from 'react';
import { PracticeQuestion,type PracticeResponse } from './PracticeQuestion';
import { readOffline,prepareOfflineLevel,saveOfflineLevelAnswer,queueOfflineLevel,syncOfflineLevel,discardSavedLevel,type SavedLevel,guestOwner } from './offlineStore';
import {message} from './ui';
import {UiText, useUiText} from './learnerLanguage';
export function OfflineLevel({owner,allowPrepare,online}:{owner:string;allowPrepare:boolean;online:boolean}){
 const t=useUiText();
 const [saved,setSaved]=useState<SavedLevel|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{let live=true;const read=()=>void readOffline(owner).then(x=>{if(live)setSaved(x.officialLevel??null);}).catch(()=>undefined);read();const listener=(e:Event)=>{if((e as CustomEvent).detail===owner)read();};window.addEventListener('brahmastra-offline-change',listener);return()=>{live=false;window.removeEventListener('brahmastra-offline-change',listener);};},[owner]);
 if(owner===guestOwner||(!allowPrepare&&!saved))return null;
 async function run(work:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await work();}catch(e){setError(message(e));}finally{lock.current=false;setBusy(false);}}
 const item=saved?.items.find(q=>!saved.confirmed.includes(q.id)&&!Object.prototype.hasOwnProperty.call(saved.picks,q.id));
 const done=(saved?.confirmed.length??0)+Object.keys(saved?.picks??{}).length;
 function answer(value:PracticeResponse){if(!saved||!item)return;void run(async()=>{setSaved(await saveOfflineLevelAnswer(owner,saved.id,item.id,value));});}
 return <section className="panel offline-download"><h2><UiText text="Official level offline"/></h2><p><UiText text="Download your current server-assigned level while connected. Answers are saved on this device; only the server grades them and unlocks the next level. Previously submitted answers stay authoritative."/></p>
 {saved?.result?<><p>{t("Level")} {saved.result.level}: {saved.result.score}/{saved.result.total} · {t(saved.result.passed?'Passed':'Retry required')}</p>{saved.result.alreadyFinished&&<p><UiText text="This level was already graded online; the original result is shown."/></p>}</>:saved?<><p>{t("Level")} {saved.level} · {done}/{saved.items.length} {t("saved")}</p>{saved.queued?<><p>{t("Ready to sync.")} {t(online?'Connect to the server to grade this attempt.':'Will sync when connected.')}</p><button className="button primary" disabled={!online||busy} onClick={()=>void run(async()=>{await syncOfflineLevel(owner);setSaved((await readOffline(owner)).officialLevel??null);})}>{t("Sync and grade")}</button></>:!open?<button className="button primary" disabled={busy} onClick={()=>setOpen(true)}>{t("Continue saved level")}</button>:item?<PracticeQuestion key={saved.id+':'+item.id} item={item} index={saved.items.indexOf(item)} total={saved.items.length} answered={done} context={t('Offline')+' · '+t('Level')+' '+saved.level} busy={busy} error={error} check={answer} next={()=>undefined} deferred/>:<button className="button primary" disabled={busy} onClick={()=>void run(async()=>{setSaved(await queueOfflineLevel(owner,saved.id));setOpen(false);if(online){await syncOfflineLevel(owner);setSaved((await readOffline(owner)).officialLevel??null);}})}>{t("Finish and sync when connected")}</button>}
 <button className="button outline compact" disabled={busy} onClick={()=>{if(window.confirm(t('Remove this downloaded copy and unsynced answers? The server attempt stays saved.')))void run(async()=>{await discardSavedLevel(owner,saved.id);setSaved(null);setOpen(false);});}}>{t("Remove saved copy")}</button></>:null}
 {allowPrepare&&online&&(!saved||saved.result)&&<button className="button primary" disabled={busy} onClick={()=>void run(async()=>{setSaved(await prepareOfflineLevel(owner));setOpen(true);})}>{t("Download current level")}</button>}
 {error&&<p role="alert">{error}</p>}</section>;
}
