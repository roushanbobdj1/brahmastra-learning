import type {Word,VocabularyScope} from './journey';
import {levels} from './types';
const prefix='brahmastra-public-vocabulary-v2:';
const ttl=10*60*1000;
type Cache={expires:number;words:Word[]};
const memory=new Map<VocabularyScope,Cache>();
const pending=new Map<VocabularyScope,Promise<Word[]>>();
let generation=0;
export function invalidatePublishedVocabulary(){
 generation++;memory.clear();pending.clear();
 try{localStorage.removeItem('brahmastra-public-vocabulary-v1');for(const scope of ['all',...levels.flatMap(l=>['spotlight:'+l,'games:'+l])])localStorage.removeItem(prefix+scope);}catch{/* optional cache */}
}
function valid(value:unknown):value is Cache{
 if(!value||typeof value!=='object')return false;
 const v=value as Cache;
 return Number.isFinite(v.expires)&&v.expires>Date.now()&&v.expires<=Date.now()+ttl&&Array.isArray(v.words)&&v.words.length<=50000&&v.words.every(w=>w&&typeof w.id==='string'&&typeof w.en==='string'&&typeof w.hi==='string'&&typeof w.example==='string'&&typeof w.level==='string');
}
export function getPublishedVocabulary(fetchAll:()=>Promise<Word[]>,scope:VocabularyScope='all'):Promise<Word[]>{
 const key=prefix+scope,cached=memory.get(scope),outstanding=pending.get(scope);
 if(cached&&cached.expires>Date.now())return Promise.resolve(cached.words);
 if(outstanding)return outstanding;
 try{const saved=localStorage.getItem(key);if(saved){const parsed:unknown=JSON.parse(saved);if(valid(parsed)){memory.set(scope,parsed);return Promise.resolve(parsed.words);}}}catch{/* optional storage */}
 const epoch=generation;
 const task=fetchAll().then(words=>{
   if(epoch===generation){const entry={expires:Date.now()+ttl,words};memory.set(scope,entry);try{localStorage.setItem(key,JSON.stringify(entry));}catch{/* optional disk cache */}}
   return words;
 }).finally(()=>{if(pending.get(scope)===task)pending.delete(scope);});
 pending.set(scope,task);return task;
}
