type Language = 'en' | 'hi';
export const voiceOptions = {
  en: { female: 'charvi', male: 'satvik' },
  hi: { female: 'charvi', male: 'satvik' },
} as const;
const voiceKey = 'brahmastra-local-voices';
export function savedVoice(language: Language): string {
  try {
    return JSON.parse(localStorage.getItem(voiceKey) || '{}')[language] === 'satvik' ? 'satvik' : 'charvi';
  } catch { return 'charvi'; }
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
  | {type:'ready'}
  | {type:'error'; id?:number; message:string}
  | {type:'chunk'; id:number; audio:Float32Array}
  | {type:'done'; id:number};
let worker: Worker | undefined;
let workerReady: Promise<void> | undefined;
let resolveReady: (() => void) | undefined;
let rejectReady: ((error: Error) => void) | undefined;
let sequence = 0;
const pending = new Map<number,{chunks:Float32Array[];resolve:(audio:Float32Array)=>void;reject:(error:Error)=>void}>();
let current: (() => void) | undefined;
let audioContext: AudioContext | undefined;
const cache = new Map<string,AudioBuffer>();
export function stopSpeech() { current?.(); }
function localWorker() {
  if (worker && workerReady) return workerReady;
  worker = new Worker(new URL('mithi/worker.mjs',document.baseURI),{type:'module'});
  // The worker loads the bundled voice files; no Azure account or device voice is needed.
  workerReady = new Promise<void>((resolve,reject) => { resolveReady=resolve; rejectReady=reject; });
  worker.onmessage = (event:MessageEvent<WorkerMessage>) => {
    const message = event.data;
    if (message.type === 'ready') { resolveReady?.(); return; }
    if (message.type === 'error') {
      const error = new Error(message.message);
      if (message.id && pending.has(message.id)) { pending.get(message.id)!.reject(error); pending.delete(message.id); }
      else {
        rejectReady?.(error);
        worker?.terminate(); worker=undefined; workerReady=undefined;
      }
      return;
    }
    if (message.type === 'chunk') pending.get(message.id)?.chunks.push(message.audio);
    if (message.type === 'done') {
      const request=pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      const size=request.chunks.reduce((sum,chunk)=>sum+chunk.length,0);
      const audio=new Float32Array(size);
      let offset=0;
      for (const chunk of request.chunks) { audio.set(chunk,offset);offset+=chunk.length; }
      request.resolve(audio);
    }
  };
  worker.onerror = () => {
    const error=new Error('Voice model could not load. Check your connection and try again.');
    rejectReady?.(error);
    for (const request of pending.values()) request.reject(error);
    pending.clear();
    worker?.terminate();worker=undefined;workerReady=undefined;
  };
  worker.postMessage({type:'init',base:new URL('mithi/models/',document.baseURI).href,threads:2});
  return workerReady;
}
async function synthesize(text:string, lang:Language, voice:string, speed:number, signal:AbortSignal) {
  await localWorker();
  if (signal.aborted) throw new DOMException('Stopped','AbortError');
  const id=++sequence;
  return new Promise<Float32Array>((resolve,reject)=>{
    const abort=()=>{
      worker?.postMessage({type:'stop'});
      pending.delete(id);
      reject(new DOMException('Stopped','AbortError'));
    };
    signal.addEventListener('abort',abort,{once:true});
    pending.set(id,{chunks:[],resolve:audio=>{signal.removeEventListener('abort',abort);resolve(audio);},
      reject:error=>{signal.removeEventListener('abort',abort);reject(error);}});
    worker!.postMessage({type:'synth',id,text,lang,voice,opts:{speed,writer_temp:.7,pitch_shift:.6,seed:0}});
  });
}
export function playSpeech(text:string, language='en',events:{
  start?:()=>void;end?:()=>void;stop?:()=>void;error?:(message:string)=>void;
}={},rate=.86,mode:'mixed'|'quiz'='mixed') {
  stopSpeech();
  if (!('AudioContext' in window) || !('Worker' in window)) {
    events.error?.('This browser cannot run the local voice model. Update Chrome and try again.');
    return () => {};
  }
  const context=audioContext ??= new AudioContext();
  const unlocked=context.resume(); // Resume while the phone still has the tap gesture.
  const clean=mode==='quiz'?quizSpeechText(text):text.replace(/\s+/g,' ').trim();
  const parts=(mode==='quiz'?[{text:clean,lang:language.startsWith('hi')?'hi-IN':'en-IN'}]:speechParts(clean,language))
    .flatMap(part=>part.text.match(/.{1,180}(?:\s|$)|\S{1,180}/gu)?.map(text=>({text:text.trim(),lang:part.lang}))??[])
    .filter(part=>part.text);
  if (!parts.length) { events.error?.('There are no words to read.');return () => {}; }
  let live=true,started=false;
  let source:AudioBufferSourceNode|undefined;
  const controller=new AbortController();
  const stop=()=>{
    if (!live) return;
    live=false;controller.abort();
    if (source) {try {source.stop();} catch { /* Already stopped. */ }}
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
      for (const part of parts) {
        if (!live) return;
        const lang=part.lang.startsWith('hi')?'hi':'en';
        const voice=savedVoice(lang);
        const speed=Math.max(.6,Math.min(1.1,rate));
        const key=JSON.stringify([part.text,lang,voice,speed]);
        let buffer=cache.get(key);
        if (!buffer) {
          const samples=await synthesize(part.text,lang,voice,speed,controller.signal);
          if (!samples.length) throw new Error('Voice produced no audio. Please try again.');
          buffer=context.createBuffer(1,samples.length,24000);
          buffer.getChannelData(0).set(samples);
          if (cache.size>=80) cache.delete(cache.keys().next().value!);
          cache.set(key,buffer);
        }
        if (!live) return;
        source=context.createBufferSource();
        source.buffer=buffer;source.connect(context.destination);
        if (!started) {started=true;events.start?.();}
        await new Promise<void>((resolve,reject)=>{
          source!.onended=()=>resolve();
          try {source!.start();} catch(error) {reject(error);}
        });
        source=undefined;
      }
      if (live) {stop();events.end?.();}
    } catch(error) {
      if (!live) return;
      stop();events.error?.(error instanceof Error ? error.message:'Voice could not play. Please try again.');
    }
  })();
  return stop;
}
