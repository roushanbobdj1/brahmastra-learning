import type { Word } from './journey';
const key='brahmastra-public-vocabulary-v1';
const ttl=10*60*1000;
type Cache={expires:number;words:Word[]};
let memory:Cache|null=null;
let pending:Promise<Word[]>|null=null;
let generation=0;
export function invalidatePublishedVocabulary(){generation++;memory=null;pending=null;try{localStorage.removeItem(key);}catch{/* optional cache */}}
function valid(value:unknown):value is Cache{
  if(!value||typeof value!=='object')return false;
  const v=value as Cache;
  return Number.isFinite(v.expires)&&v.expires>Date.now()&&v.expires<=Date.now()+ttl&&Array.isArray(v.words)&&v.words.length<=50000&&v.words.every(w=>w&&typeof w.id==='string'&&typeof w.en==='string'&&typeof w.hi==='string'&&typeof w.example==='string'&&typeof w.level==='string');
}
export function getPublishedVocabulary(fetchAll:()=>Promise<Word[]>):Promise<Word[]>{
 if(memory&&memory.expires>Date.now())return Promise.resolve(memory.words);
 if(pending)return pending;
 try{const saved=localStorage.getItem(key);if(saved){const parsed:unknown=JSON.parse(saved);if(valid(parsed)){memory=parsed;return Promise.resolve(parsed.words);}}}catch{/* storage unavailable */}
 const epoch=generation;
 const task=fetchAll().then(words=>{
   if(epoch===generation){memory={expires:Date.now()+ttl,words};try{localStorage.setItem(key,JSON.stringify(memory));}catch{/* optional disk cache */}}
   return words;
 }).finally(()=>{if(pending===task)pending=null;});
 pending=task;return task;
}
