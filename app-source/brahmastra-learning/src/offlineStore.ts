import { supabase, addDays, dayIn } from './api';
import { beginLevel,getLevelOverview,submitOfflineLevel,type OfflineLevelResult } from './levelPath';
import type { PracticeItem } from './Practice';
import type { PracticeResponse } from './PracticeQuestion';
import { studyRpc } from './study';
import type { Word } from './journey';
import type { Article, Quiz } from './types';

export type OfflineKind = 'words' | 'grammar' | 'game' | 'quiz_revision' | 'news_revision' | 'knowledge';
export type Exercise = { prompt: string; options: string[]; answer: number; explanation: string };
export type Revision = { day: string; questions: Exercise[]; hindi?: Exercise[] };
export type OfflinePack = { downloadedAt: string; days: string[]; words: Word[]; knowledge: Article[]; quizzes: Revision[]; news: Revision[] };
export type Activity = { activity_id: string; kind: OfflineKind; label: string; score: number; total: number; completed_at: string; synced: boolean };
export type SavedLevel={id:string;level:number;items:PracticeItem[];confirmed:string[];picks:Record<string,PracticeResponse>;queued:boolean;result?:OfflineLevelResult};
type LocalData = { owner: string; officialLevel?:SavedLevel; pack?: OfflinePack; activity: Activity[]; drafts: Record<string,string> };
export const guestOwner = 'guest';
const ownerKey = 'brahmastra-offline-owner-v1';
const blank = (owner: string): LocalData => ({owner,activity:[],drafts:{}});
export function savedOfflineOwner() { try { return localStorage.getItem(ownerKey); } catch { return null; } }
export function forgetOfflineOwner() { try { localStorage.removeItem(ownerKey); } catch { /* unavailable */ } }
function remember(owner: string) { if (owner !== guestOwner) { try { localStorage.setItem(ownerKey,owner); } catch { /* unavailable */ } } }

let opening: Promise<IDBDatabase> | undefined;
function database() {
  if (!opening) opening = new Promise<IDBDatabase>((resolve,reject) => {
    if (!('indexedDB' in globalThis)) { reject(new Error('Offline storage is unavailable in this browser.')); return; }
    const request = indexedDB.open('brahmastra-offline-v1',1);
    request.onupgradeneeded = () => request.result.createObjectStore('learners',{keyPath:'owner'});
    request.onsuccess = () => { const db=request.result; db.onversionchange=()=>{db.close();opening=undefined;}; resolve(db); };
    request.onerror = () => reject(request.error ?? new Error('Could not open offline storage.'));
    request.onblocked = () => reject(new Error('Close other Brahmastra tabs and try again.'));
  }).catch(error => { opening=undefined; throw error; });
  return opening;
}
export async function readOffline(owner: string): Promise<LocalData> {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const req=db.transaction('learners','readonly').objectStore('learners').get(owner);
    req.onsuccess=()=>resolve(req.result ?? blank(owner));
    req.onerror=()=>reject(req.error);
  });
}
// Atomic read-modify-write prevents two tabs from overwriting each other's queued activity.
async function change(owner: string, update: (data:LocalData)=>LocalData) {
  const db=await database();
  return new Promise<LocalData>((resolve,reject)=>{
    const tx=db.transaction('learners','readwrite'), store=tx.objectStore('learners'), req=store.get(owner);
    let next:LocalData;
    req.onsuccess=()=>{try { next=update(req.result ?? blank(owner)); store.put(next); } catch(error) { tx.abort(); reject(error); }};
    tx.oncomplete=()=>{window.dispatchEvent(new CustomEvent('brahmastra-offline-change',{detail:owner}));resolve(next);};
    tx.onerror=()=>reject(tx.error ?? new Error('Offline save failed.'));
    tx.onabort=()=>reject(tx.error ?? new Error('Offline save cancelled.'));
  });
}
export async function savePack(owner:string,pack:OfflinePack) {
  await change(owner,data=>({...data,pack}));
  remember(owner);
  // Persistence is a request, not a guarantee; downloads may be evicted by the browser.
  try { await navigator.storage?.persist?.(); } catch { /* optional */ }
}
export async function removePack(owner:string) { await change(owner,data=>({...data,pack:undefined})); }
export async function saveDraft(owner:string,key:string,text:string) {
  if(text.length>6000)throw new Error('Draft exceeds 6000 characters.');
  await change(owner,data=>({...data,drafts:{...data.drafts,[key]:text}}));
}
export async function saveActivity(owner:string,event:Activity) {
  return change(owner,data=>data.activity.some(a=>a.activity_id===event.activity_id)?data:{...data,activity:[event,...data.activity]});
}
export function makeActivity(kind:OfflineKind,label:string,score:number,total:number):Activity {
  return {activity_id:crypto.randomUUID(),kind,label:label.slice(0,160),score,total,completed_at:new Date().toISOString(),synced:false};
}
const inFlight=new Map<string,Promise<number>>();
export function syncOffline(owner:string):Promise<number> {
  if(owner===guestOwner || !navigator.onLine || !supabase) return Promise.resolve(0);
  const existing=inFlight.get(owner);if(existing)return existing;
  const task=(async()=>{
    const {data,error}=await supabase!.auth.getSession();
    if(error || data.session?.user.id!==owner) return 0;
    const pending=(await readOffline(owner)).activity.filter(a=>!a.synced);
    let count=0;
    for(let i=0;i<pending.length;i+=50){
      const batch=pending.slice(i,i+50);
      const rows=batch.map(({synced:_synced,...a})=>({...a,user_id:owner}));
      const {error:writeError}=await supabase!.from('offline_learning_activity').upsert(rows,{onConflict:'user_id,activity_id',ignoreDuplicates:true});
      if(writeError)throw new Error(writeError.message);
      const ids=new Set(batch.map(a=>a.activity_id));
      await change(owner,current=>({...current,activity:current.activity.map(a=>ids.has(a.activity_id)?{...a,synced:true}:a)}));
      count+=batch.length;
    }
    return count;
  })().finally(()=>inFlight.delete(owner));
  inFlight.set(owner,task);return task;
}
export async function cloudActivity(owner:string) {
  if(!supabase || owner===guestOwner || !navigator.onLine)return null;
  const {count,error}=await supabase.from('offline_learning_activity').select('activity_id',{count:'exact',head:true}).eq('user_id',owner);
  if(error)throw new Error(error.message);return count;
}
type DailyEdition = {day:string;dates:{day:string;words:boolean;knowledge:boolean}[];words:Word[];knowledge:Article[]};
type NewsArchive = {day:string;questions:{en:{question:string;options:string[]};hi:{question:string;options:string[]};answer:number;explanationEn:string;explanationHi:string;sourceTitle:string;sourcePublishedOn:string}[]}[];
export async function downloadOfflinePack(owner:string,vocabulary:Word[]):Promise<OfflinePack> {
  if(!supabase || owner===guestOwner || !navigator.onLine)throw new Error('Connect and sign in to download.');
  const {data,error}=await supabase.auth.getSession();if(error || data.session?.user.id!==owner)throw new Error('Sign in again to download.');
  const today=dayIn('Asia/Kolkata'),oldest=addDays(today,-7);
  const current=await studyRpc<DailyEdition>('study_daily_content');
  const eligible=current.dates.filter(d=>d.day>=oldest && d.day<today && (d.words||d.knowledge)).slice(0,6);
  const editions=[current,...await Promise.all(eligible.map(d=>studyRpc<DailyEdition>('study_daily_content',{selected_day:d.day})))];
  const history=await studyRpc<{day:string}[]>('study_quiz_history',{weekly:false});
  const revisionDays=history.filter(d=>d.day>=oldest&&d.day<today).slice(0,7);
  const archives=await Promise.all(revisionDays.map(d=>studyRpc<Quiz|null>('study_quiz_history',{weekly:false,selected_day:d.day})));
  const quizzes=archives.flatMap(q=>{
    if(!q || q.day>=today)return [];
    const questions=q.questions.flatMap(item=>{
      const graded=q.result?.answers[item.id];const answer=graded?.correct??item.answer;
      if(answer===undefined || !Number.isInteger(answer)||answer<0||answer>=item.options.length)return [];
      return [{prompt:item.prompt,options:item.options,answer,explanation:graded?.explanation??item.explanation??'Review the correct answer.'}];
    });
    return questions.length?[{day:q.day,questions}]:[];
  });
  const news=(await studyRpc<NewsArchive>('offline_news_archive')).filter(e=>e.day<today&&e.day>=oldest).map(e=>{
    const convert=(lang:'en'|'hi')=>e.questions.map(q=>({prompt:q[lang].question,options:q[lang].options,answer:q.answer,explanation:(lang==='hi'?q.explanationHi:q.explanationEn)+' — '+q.sourceTitle+' ('+q.sourcePublishedOn+')'}));
    return {day:e.day,questions:convert('en'),hindi:convert('hi')};
  });
  const words=[...new Map([...vocabulary,...editions.flatMap(e=>e.words)].filter(w=>w.id&&w.en&&w.hi).map(w=>[w.id,{id:w.id,en:w.en,hi:w.hi,example:w.example,level:w.level}])).values()];
  const knowledge=[...new Map(editions.flatMap(e=>e.knowledge).map(a=>[a.id,{id:a.id,kind:a.kind,category:a.category,title:a.title,summary:a.summary,paragraphs:a.paragraphs,action:a.action,sourceTitle:a.sourceTitle,sourcePublishedAt:a.sourcePublishedAt}])).values()];
  const pack={downloadedAt:new Date().toISOString(),days:editions.map(e=>e.day),words,knowledge,quizzes,news};
  await savePack(owner,pack);return pack;
}

async function verifiedOnlineOwner(owner:string){
 if(owner===guestOwner||!navigator.onLine||!supabase)throw new Error('Connect and sign in to continue.');
 const {data,error}=await supabase.auth.getSession();
 if(error||data.session?.user.id!==owner)throw new Error('Sign in to the same account.');
}
export async function prepareOfflineLevel(owner:string){
 await verifiedOnlineOwner(owner);
 const saved=(await readOffline(owner)).officialLevel;
 if(saved&&!saved.result)return saved;
 let overview=await getLevelOverview();
 if(!overview.attempt||overview.attempt.finished)overview=await beginLevel();
 const a=overview.attempt;
 if(!a||a.finished)throw new Error('No available level to download.');
 // Only assigned public prompts; no grading key or feedback is persisted.
 const officialLevel:SavedLevel={id:a.id,level:overview.level,items:a.items,confirmed:Object.keys(a.answers),picks:{},queued:false};
 const data=await change(owner,old=>old.officialLevel&&!old.officialLevel.result?old:{...old,officialLevel});
 remember(owner);
 return data.officialLevel!;
}
export async function saveOfflineLevelAnswer(owner:string,id:string,qid:string,value:PracticeResponse){
 const data=await change(owner,old=>{const a=old.officialLevel;
  if(!a||a.id!==id||a.queued||a.result||!a.items.some(q=>q.id===qid)||a.confirmed.includes(qid))throw new Error('This saved level has changed.');
  if(JSON.stringify(value).length>9500)throw new Error('Answer too long.');
  return {...old,officialLevel:{...a,picks:{...a.picks,[qid]:value}}};
 });return data.officialLevel!;
}
export async function queueOfflineLevel(owner:string,id:string){
 const data=await change(owner,old=>{const a=old.officialLevel;if(!a||a.id!==id||a.result)throw new Error('No saved level.');
  if(a.items.some(q=>!a.confirmed.includes(q.id)&&!Object.prototype.hasOwnProperty.call(a.picks,q.id)))throw new Error('Save every answer first.');
  return {...old,officialLevel:{...a,queued:true}};
 });return data.officialLevel!;
}
const levelSyncInFlight=new Map<string,Promise<OfflineLevelResult|null>>();
export function syncOfflineLevel(owner:string):Promise<OfflineLevelResult|null>{
 if(owner===guestOwner||!navigator.onLine||!supabase)return Promise.resolve(null);
 const existing=levelSyncInFlight.get(owner);if(existing)return existing;
 const task=(async()=>{
  // No server call for ordinary offline packs without a submitted level.
  const a=(await readOffline(owner)).officialLevel;
  if(!a?.queued||a.result)return a?.result??null;
  await verifiedOnlineOwner(owner);
  const result=await submitOfflineLevel(a.id,a.picks);
  await change(owner,old=>old.officialLevel?.id===a.id?{...old,officialLevel:{...old.officialLevel,result}}:old);
  return result;
 })().finally(()=>levelSyncInFlight.delete(owner));
 levelSyncInFlight.set(owner,task);return task;
}
export async function discardSavedLevel(owner:string,id:string){
 await change(owner,old=>old.officialLevel?.id===id?{...old,officialLevel:undefined}:old);
}
