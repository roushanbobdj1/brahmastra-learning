type Language = 'en' | 'hi';
export const voiceOptions = {
  en: { female: 'charvi', male: 'satvik' },
  hi: { female: 'charvi', male: 'satvik' },
} as const;
const voiceKey = 'brahmastra-local-voices';
export function savedVoice(language: Language): string {
  try { return JSON.parse(localStorage.getItem(voiceKey) || '{}')[language] === 'satvik' ? 'satvik' : 'charvi'; }
  catch { return 'charvi'; }
}
export function chooseVoice(language: Language, voice: string) {
  if (voice !== 'satvik' && voice !== 'charvi') return;
  localStorage.setItem(voiceKey, JSON.stringify({
    en: language === 'en' ? voice : savedVoice('en'),
    hi: language === 'hi' ? voice : savedVoice('hi'),
  }));
  stopSpeech();
}
export function quizSpeechText(text: string) {
  return text.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
export function speechParts(text: string, language = 'en') {
  let lang = language.startsWith('hi') ? 'hi-IN' : 'en-IN';
  return (text.match(/[\u0900-\u097f]+|[A-Za-z]+|[^A-Za-z\u0900-\u097f]+/g) ?? []).reduce<{text:string;lang:string}[]>((parts, token) => {
    const next = /[\u0900-\u097f]/.test(token) ? 'hi-IN' : /[A-Za-z]/.test(token) ? 'en-IN' : lang;
    if (next !== lang || !parts.length) parts.push({text:token,lang:next});
    else parts[parts.length-1].text += token;
    lang = next;
    return parts;
  }, []).filter(part => part.text.trim());
}

type WorkerMessage =
  | {type:'ready'} | {type:'error';id?:number;message:string}
  | {type:'chunk';id:number;audio:Float32Array} | {type:'done';id:number}
  | {type:'warmed';id?:number;lang?:Language} | {type:'progress'};
type AudioTask = {
  id:number;key:string;text:string;lang:Language;voice:string;speed:number;
  chunks:Float32Array[];listeners:Set<(chunk:Float32Array)=>void>;
  resolve:(chunks:Float32Array[])=>void;reject:(error:Error)=>void;
  promise:Promise<Float32Array[]>;started:boolean;
};
let worker: Worker | undefined;
let workerReady: Promise<void> | undefined;
let resolveReady: (()=>void) | undefined;
let rejectReady: ((error:Error)=>void) | undefined;
let ready = false;
let sequence = 0;
let active: AudioTask | undefined;
const tasks = new Map<string,AudioTask>();
const queue: AudioTask[] = [];
const cache = new Map<string,Float32Array[]>();
let cacheSamples = 0;
const MAX_CACHE_SAMPLES = 24_000 * 120;
let current: (()=>void) | undefined;
let audioContext: AudioContext | undefined;

export function stopSpeech() { current?.(); }
export function voiceIsReady() { return ready; }
function stopped() { return new DOMException('Stopped','AbortError'); }
function cancelAllTasks() {
  if (!tasks.size) return;
  if (active) worker?.postMessage({type:'stop',id:active.id});
  for (const task of tasks.values()) task.reject(stopped());
  tasks.clear();queue.length=0;active=undefined;
}
function failWorker(error: Error) {
  rejectReady?.(error);
  worker?.terminate(); worker=undefined;workerReady=undefined;ready=false;
  for (const task of tasks.values()) task.reject(error);
  tasks.clear();queue.length=0;active=undefined;
}
function pump() {
  if (!ready || active || !worker) return;
  const task=queue.shift();
  if (!task) return;
  active=task;task.started=true;
  worker.postMessage({type:'synth',id:task.id,text:task.text,lang:task.lang,voice:task.voice,
    opts:{speed:task.speed,writer_temp:.7,pitch_shift:.6,seed:0}});
}
function remember(key:string,chunks:Float32Array[]) {
  const samples=chunks.reduce((total,chunk)=>total+chunk.length,0);
  if (!samples || samples>MAX_CACHE_SAMPLES) return;
  while (cache.size>=80 || cacheSamples+samples>MAX_CACHE_SAMPLES) {
    const oldest=cache.keys().next().value;
    if (!oldest) break;
    cacheSamples-=cache.get(oldest)!.reduce((total,chunk)=>total+chunk.length,0);
    cache.delete(oldest);
  }
  cache.set(key,chunks);cacheSamples+=samples;
}
function localWorker() {
  if (worker && workerReady) return workerReady;
  worker = new Worker(new URL('mithi/worker.mjs',document.baseURI),{type:'module'});
  workerReady = new Promise<void>((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
  worker.onmessage = (event:MessageEvent<WorkerMessage>) => {
    const message=event.data;
    if (message.type==='ready') {
      ready=true;resolveReady?.();pump();
      // Both languages use the same bundled model. Warm-up runs silently after init.
      worker?.postMessage({type:'warmup',id:++sequence,lang:'hi',voice:savedVoice('hi'),text:'नमस्ते'});
      worker?.postMessage({type:'warmup',id:++sequence,lang:'en',voice:savedVoice('en'),text:'Hello'});
      return;
    }
    if (message.type==='error') {
      if (message.id && active?.id===message.id) {
        const task=active;active=undefined;tasks.delete(task.key);
        task.reject(new Error(message.message));pump();
      } else if (!message.id) failWorker(new Error(message.message));
      return;
    }
    if (message.type==='chunk' && active?.id===message.id) {
      active.chunks.push(message.audio);
      for (const listener of active.listeners) listener(message.audio);
    }
    if (message.type==='done' && active?.id===message.id) {
      const task=active;active=undefined;tasks.delete(task.key);
      remember(task.key,task.chunks);task.resolve(task.chunks);pump();
    }
  };
  worker.onerror=()=>failWorker(new Error('Voice model could not load. Check your connection and try again.'));
  worker.postMessage({type:'init',base:new URL('mithi/models/',document.baseURI).href,threads:2});
  return workerReady;
}
export function preloadSpeech() {
  if (!('Worker' in window)) return;
  try { void localWorker().catch(()=>undefined); }
  catch { /* Voice remains optional while the app opens. */ }
}
export function scheduleVoicePreload() {
  if (!('Worker' in window)) return;
  const idle=window as Window & {requestIdleCallback?: (callback:()=>void,options?:{timeout:number})=>number};
  if (idle.requestIdleCallback) idle.requestIdleCallback(preloadSpeech,{timeout:3000});
  else window.setTimeout(preloadSpeech,1000);
}
function split(text:string,language:string,mode:'mixed'|'quiz') {
  const clean=mode==='quiz'?quizSpeechText(text):text.replace(/\s+/g,' ').trim();
  return (mode==='quiz'?[{text:clean,lang:language.startsWith('hi')?'hi-IN':'en-IN'}]:speechParts(clean,language))
    .flatMap(part=>part.text.match(/.{1,180}(?:\s|$)|\S{1,180}/gu)?.map(text=>({text:text.trim(),lang:part.lang}))??[])
    .filter(part=>part.text);
}
function requestAudio(text:string,lang:Language,voice:string,speed:number,signal:AbortSignal,onChunk:(chunk:Float32Array)=>void,priority=false) {
  const key=JSON.stringify([text,lang,voice,speed]);
  const cached=cache.get(key);
  if (cached) {
    cache.delete(key);cache.set(key,cached);
    for (const chunk of cached) onChunk(chunk);
    return Promise.resolve(cached);
  }
  if (signal.aborted) return Promise.reject(stopped());
  let task=tasks.get(key);
  if (!task) {
    let resolve!:(chunks:Float32Array[])=>void,reject!:(error:Error)=>void;
    const promise=new Promise<Float32Array[]>((ok,fail)=>{resolve=ok;reject=fail;});
    task={id:++sequence,key,text,lang,voice,speed,chunks:[],listeners:new Set(),resolve,reject,promise,started:false};
    tasks.set(key,task);
    if (priority) queue.unshift(task); else queue.push(task);
    pump();
  }
  for (const chunk of task.chunks) onChunk(chunk);
  task.listeners.add(onChunk);
  const request=task;
  return new Promise<Float32Array[]>((resolve,reject)=>{
    const abort=()=>{
      request.listeners.delete(onChunk);
      if (!request.listeners.size && tasks.get(key)===request) {
        tasks.delete(key);
        if (active===request) {active=undefined;worker?.postMessage({type:'stop',id:request.id});pump();}
        else {const index=queue.indexOf(request);if(index>=0) queue.splice(index,1);}
        request.reject(stopped());
      }
      reject(stopped());
    };
    signal.addEventListener('abort',abort,{once:true});
    request.promise.then(value=>{signal.removeEventListener('abort',abort);request.listeners.delete(onChunk);resolve(value);},
      error=>{signal.removeEventListener('abort',abort);request.listeners.delete(onChunk);reject(error);});
  });
}
export function prefetchSpeech(text:string,language='en',rate=.86,mode:'mixed'|'quiz'='mixed') {
  const controller=new AbortController();
  if (!('Worker' in window)) return () => {};
  const parts=split(text,language,mode);
  void (async()=>{
    try {
      await localWorker();
      for (const part of parts) {
        if (controller.signal.aborted) return;
        const lang:Language=part.lang.startsWith('hi')?'hi':'en';
        await requestAudio(part.text,lang,savedVoice(lang),Math.max(.6,Math.min(1.1,rate)),controller.signal,()=>{});
      }
    } catch { /* Prefetch must never interrupt the page. */ }
  })();
  return () => controller.abort();
}
export function playSpeech(text:string,language='en',events:{
  loading?:()=>void;starting?:()=>void;start?:()=>void;end?:()=>void;stop?:()=>void;error?:(message:string)=>void;
}={},rate=.86,mode:'mixed'|'quiz'='mixed') {
  stopSpeech();
  if (!('AudioContext' in window) || !('Worker' in window)) {
    events.error?.('This browser cannot run the local voice model. Update Chrome and try again.');
    return () => {};
  }
  const context=audioContext??=new AudioContext();
  const unlocked=context.resume(); // Must run in the mobile tap gesture.
  const parts=split(text,language,mode);
  if (!parts.length) {events.error?.('There are no words to read.');return () => {};}
  if (ready) events.starting?.(); else events.loading?.();
  let live=true,started=false,complete=false,nextTime=0;
  const sources=new Set<AudioBufferSourceNode>();
  const controller=new AbortController();
  const finish=()=>{
    if (!live || !complete || sources.size) return;
    live=false;document.removeEventListener('visibilitychange',hidden);
    if (current===stop) current=undefined;
    events.stop?.();events.end?.();
  };
  const enqueue=(samples:Float32Array)=>{
    if (!live || !samples.length) return;
    const buffer=context.createBuffer(1,samples.length,24000);
    buffer.getChannelData(0).set(samples);
    const source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
    sources.add(source);
    source.onended=()=>{sources.delete(source);finish();};
    const when=Math.max(context.currentTime,nextTime);
    source.start(when);
    nextTime=when+buffer.duration;
    if (!started) {started=true;events.start?.();}
  };
  const stop=()=>{
    if (!live) return;
    live=false;cancelAllTasks();controller.abort();
    for (const source of sources) {try {source.stop();} catch { /* Already stopped. */ }}
    sources.clear();nextTime=0;
    document.removeEventListener('visibilitychange',hidden);
    if (current===stop) current=undefined;
    events.stop?.();
  };
  function hidden() {if (document.hidden) stop();}
  document.addEventListener('visibilitychange',hidden);
  current=stop;
  void (async()=>{
    try {
      await unlocked;
      await localWorker();
      if (!live) return;
      if (!started) events.starting?.();
      for (const part of parts) {
        if (!live) return;
        const lang:Language=part.lang.startsWith('hi')?'hi':'en';
        const chunks=await requestAudio(part.text,lang,savedVoice(lang),Math.max(.6,Math.min(1.1,rate)),controller.signal,enqueue,true);
        if (!chunks.length) throw new Error('Voice produced no audio. Please try again.');
      }
      complete=true;finish();
    } catch(error) {
      if (!live) return;
      stop();events.error?.(error instanceof Error ? error.message:'Voice could not play. Please try again.');
    }
  })();
  return stop;
}
