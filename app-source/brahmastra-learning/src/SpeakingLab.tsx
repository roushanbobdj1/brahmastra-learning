import { useEffect,useRef,useState } from 'react';
import { AudioLines,BookOpen,Check,CheckCircle2,ChevronRight,Headphones,History,MessageCircle,Mic,RefreshCw,Sparkles,Square,Trophy,Volume2 } from 'lucide-react';
import { speakingTopics,speakingLevels,validFeedback,type SpeakingLanguage,type SpeakingFeedback,type SpeakingState } from '../supabase/functions/_shared/speaking-lab-lessons';
import { supabase } from './api';
import { studyRpc } from './study';
import { recordingToWav,wavBase64,preferredRecorderMime,createAudioContext } from './speakingAudio';
import './learning-extras.css';
import './speaking-academy.css';

type PracticeRecord={language:SpeakingLanguage;topic:string;date?:string};
type HistoryRecord=PracticeRecord&{grammar:SpeakingState|null;clarity:SpeakingState|null;task:SpeakingState|null};
type Academy={practiced:PracticeRecord[];coached:PracticeRecord[];history:HistoryRecord[];used:number};
type Phase='idle'|'requesting'|'recording'|'encoding'|'checking';
const modeLabel={read:'Read & speak',repeat:'Listen & repeat',conversation:'Guided role-play',interview:'Interview practice',test:'Speaking check'} as const;
const stateLabel=(s:SpeakingState|null)=>s==='good'?'Going well':s==='practice'?'Needs practice':s==='unclear'?'Unclear':'Not rated';
const defaultOverview:Academy={practiced:[],coached:[],history:[],used:0};
export function SpeakingLab(){
 const [lang,setLang]=useState<SpeakingLanguage>('en'),[topic,setTopic]=useState(0),[view,setView]=useState<'course'|'history'>('course');
 const [phase,setPhase]=useState<Phase>('idle'),[seconds,setSeconds]=useState(0),[recording,setRecording]=useState<ArrayBuffer|null>(null),[url,setUrl]=useState('');
 const [feedback,setFeedback]=useState<SpeakingFeedback|null>(null),[issue,setIssue]=useState(''),[notice,setNotice]=useState('');
 const [overview,setOverview]=useState<Academy>(defaultOverview),[historyError,setHistoryError]=useState(''),[saving,setSaving]=useState(false);
 const [provider,setProvider]=useState<'checking'|'enabled'|'disabled'>('checking'),[providerReason,setProviderReason]=useState('approval_required'),[adult,setAdult]=useState(false),[consent,setConsent]=useState(false);
 const [speed,setSpeed]=useState(.85),[meter,setMeter]=useState<number[]>(Array(18).fill(0)),[signal,setSignal]=useState('');
 const [showExample,setShowExample]=useState(true);
 const [deviceDetails,setDeviceDetails]=useState(false);
 const rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<number|undefined>(undefined),active=useRef(true);
 const analyserContext=useRef<AudioContext|null>(null),frame=useRef<number|undefined>(undefined),maxPeak=useRef(0);
 const selected=speakingTopics[topic],lesson=selected[lang],busy=phase!=='idle';
 const practiced=new Set(overview.practiced.filter(x=>x.language===lang).map(x=>x.topic));
 const coached=new Set(overview.coached.filter(x=>x.language===lang).map(x=>x.topic));
 const done=new Set([...practiced,...coached]);
 const currentLevel=selected.level;
 async function refresh(){
   try{const result=await studyRpc<Academy>('study_speaking_academy');if(active.current){setOverview(result);setHistoryError('');}}
   catch{if(active.current)setHistoryError('Saved progress could not be loaded. Try again when connected.');}
 }
 async function checkProvider(){
   setProvider('checking');
   try{const {data,error}=await supabase!.functions.invoke('speaking-lab',{body:{mode:'status'}});if(active.current){setProvider(!error&&data?.enabled===true?'enabled':'disabled');setProviderReason(error?'connection':data?.reason??'approval_required');}}
   catch{if(active.current){setProvider('disabled');setProviderReason('connection');}}
 }
 function stopTracks(){
   stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;window.clearInterval(timer.current);
   if(frame.current!==undefined)cancelAnimationFrame(frame.current);frame.current=undefined;
   const ctx=analyserContext.current;analyserContext.current=null;if(ctx)void ctx.close().catch(()=>undefined);
 }
 useEffect(()=>{
   active.current=true;void refresh();void checkProvider();
   // Mobile browsers can suspend tabs mid-recording; stop the microphone when hidden.
   const stopOnHide=()=>{if(document.hidden&&rec.current?.state==='recording')stop();};
   const pageHide=()=>{if(rec.current?.state==='recording')stop();else stopTracks();};
   document.addEventListener('visibilitychange',stopOnHide);window.addEventListener('pagehide',pageHide);
   return()=>{active.current=false;document.removeEventListener('visibilitychange',stopOnHide);window.removeEventListener('pagehide',pageHide);if(rec.current?.state==='recording')rec.current.stop();stopTracks();if('speechSynthesis'in window)window.speechSynthesis.cancel();};
 },[]);
 useEffect(()=>{if(!recording){setUrl('');return;}const u=URL.createObjectURL(new Blob([recording],{type:'audio/wav'}));setUrl(u);return()=>URL.revokeObjectURL(u);},[recording]);
 function clear(){setRecording(null);setFeedback(null);setIssue('');setNotice('');setSeconds(0);setSignal('');setConsent(false);setAdult(false);setMeter(Array(18).fill(0));}
 function change(language:SpeakingLanguage,index:number){setLang(language);setTopic(index);clear();setShowExample(speakingTopics[index].mode!=='test');if('speechSynthesis'in window)window.speechSynthesis.cancel();}
 function listen(text:string=lesson.example){
   if(!('speechSynthesis'in window)){setIssue('Read-aloud is not available on this browser.');return;}
   window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=lang==='hi'?'hi-IN':'en-IN';u.rate=speed;
   u.onerror=e=>{if(active.current&&e.error!=='interrupted'&&e.error!=='canceled')setIssue('The requested voice is not available on this device.');};window.speechSynthesis.speak(u);
 }
 function stop(){if(rec.current?.state==='recording')rec.current.stop();stopTracks();}
 function monitor(media:MediaStream){
   try{
     const ctx=createAudioContext();analyserContext.current=ctx;const analyser=ctx.createAnalyser();analyser.fftSize=512;
     ctx.createMediaStreamSource(media).connect(analyser);const data=new Float32Array(analyser.fftSize);
     void ctx.resume().catch(()=>undefined);
     let last=0;
     function tick(t:number){if(!active.current||analyserContext.current!==ctx)return;
       analyser.getFloatTimeDomainData(data);let energy=0,peak=0;for(const sample of data){energy+=sample*sample;peak=Math.max(peak,Math.abs(sample));}
       maxPeak.current=Math.max(maxPeak.current,peak);
       if(t-last>110){last=t;const level=Math.min(1,Math.sqrt(energy/data.length)*7);setMeter(previous=>[...previous.slice(1),level]);}
       frame.current=requestAnimationFrame(tick);
     }
     frame.current=requestAnimationFrame(tick);
   }catch{/* recording still works without a meter */}
 }
 async function start(){
   if(busy||saving)return;
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){setIssue('Microphone recording is unavailable. Try a supported browser over HTTPS.');return;}
   clear();setPhase('requesting');maxPeak.current=0;
   try{
     if('speechSynthesis'in window)window.speechSynthesis.cancel();
     const media=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
     if(!active.current||document.hidden){media.getTracks().forEach(t=>t.stop());if(active.current){setPhase('idle');setIssue('Keep this tab open when starting the microphone.');}return;}
     stream.current=media;const mime=preferredRecorderMime();const recorder=mime?new MediaRecorder(media,{mimeType:mime}):new MediaRecorder(media);rec.current=recorder;const chunks:Blob[]=[];
     recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
     recorder.onerror=()=>{stopTracks();if(active.current){setPhase('idle');setIssue('Recording failed. Please try again.');}};
     recorder.onstop=async()=>{stopTracks();if(!active.current)return;setPhase('encoding');try{
       const wav=await recordingToWav(new Blob(chunks,{type:recorder.mimeType}));
       if(active.current){setRecording(wav);setSeconds(Math.round((wav.byteLength-44)/32000));const view=new DataView(wav);let sum=0;for(let i=44;i<wav.byteLength;i+=2){const x=view.getInt16(i,true)/32768;sum+=x*x;}const rms=Math.sqrt(sum/((wav.byteLength-44)/2));setSignal(rms<.004?'Recording seems quiet. Listen back and try moving closer to the microphone.':'Recording captured. Listen back before submitting.');}
     }catch(e){if(active.current)setIssue(e instanceof Error?e.message:'Recording could not be processed.');}finally{if(active.current)setPhase('idle');}};
     recorder.start();setPhase('recording');monitor(media);const began=Date.now();
     timer.current=window.setInterval(()=>{const s=Math.min(30,Math.floor((Date.now()-began)/1000));setSeconds(s);if(s>=30)stop();},200);
   }catch{stopTracks();if(active.current){setPhase('idle');setIssue('Microphone permission was denied or the microphone is unavailable.');}}
 }
 async function savePractice(){
   if(!recording||busy||saving)return;setSaving(true);setIssue('');
   try{await studyRpc('study_mark_speaking_practice',{lang,topic_key:selected.id});await refresh();if(active.current)setNotice('Self-practice saved. This is not an AI assessment.');}
   catch{if(active.current)setIssue('Could not save practice. Your recording is still here.');}
   finally{if(active.current)setSaving(false);}
 }
 async function coach(){
   if(!recording||busy||!supabase||provider!=='enabled'||!adult||!consent||overview.used>=5)return;setPhase('checking');setIssue('');setFeedback(null);
   try{
     const {data,error}=await supabase.functions.invoke('speaking-lab',{body:{language:lang,topic:selected.id,audio:wavBase64(recording),adult:true,consent:true}});
     if(error){let reason='';try{reason=(await error.context?.json())?.error??'';}catch{/* generic error */}if(reason==='approval_required'){setProvider('disabled');setProviderReason('approval_required');}throw new Error(reason==='wait'?'Wait 60 seconds between AI checks. Maximum five requests per 24 hours.':reason==='busy'?'AI quota is busy. You can still listen to your recording.':reason==='auth'?'Sign in again to request AI feedback.':reason==='approval_required'?'Cloud AI is not approved for audio processing yet.':'AI feedback is unavailable. Your local recording is still here.');}
     if(!validFeedback(data?.feedback))throw new Error('AI feedback is unavailable.');
     if(active.current){setFeedback(data.feedback);setConsent(false);await refresh();}
   }catch(e){if(active.current){setIssue(e instanceof Error?e.message:'AI feedback is unavailable.');await refresh();}}finally{if(active.current)setPhase('idle');}
 }
 const levelCount=(level:string)=>speakingTopics.filter(t=>t.level===level&&done.has(t.id)).length;
 return <div className="learning-extras speaking-lab academy"><header className="extra-hero extra-blue"><div><span className="extra-kicker"><Sparkles size={16}/> SPEAK WITH CONFIDENCE</span><h1>AI Speaking Academy</h1><p>50 structured lessons per language. Learn at your own pace, listen, speak and review.</p></div><span className="extra-mascot"><Mic size={42}/></span></header>
  <section className="panel extra-panel academy-summary"><div className="segments" role="group" aria-label="Speaking language"><button disabled={busy||saving} aria-pressed={lang==='en'} onClick={()=>change('en',topic)}>English</button><button disabled={busy||saving} aria-pressed={lang==='hi'} onClick={()=>change('hi',topic)}>हिन्दी</button></div><div className="academy-stats"><div><BookOpen size={23}/><strong>{done.size}/50</strong><small>Lessons practised</small></div><div><Trophy size={23}/><strong>{coached.size}/50</strong><small>AI-reviewed lessons</small></div><div><Sparkles size={23}/><strong>{Math.max(0,5-overview.used)}/5</strong><small>24-hour AI checks left</small></div></div><progress value={done.size} max={50} aria-label="Speaking course practice progress"/><div className="segments" role="group" aria-label="Academy section"><button disabled={busy||saving} aria-pressed={view==='course'} onClick={()=>setView('course')}>Course</button><button disabled={busy||saving} aria-pressed={view==='history'} onClick={()=>{setView('history');void refresh();}}>My history</button></div>{historyError&&<p role="status">{historyError}</p>}</section>
  {view==='history'?<section className="panel extra-panel"><h2><History size={23}/> Speaking history</h2><p>Private lesson activity and approximate AI observations. No recordings or transcripts are saved by Brahmastra.</p><button className="button outline compact" onClick={()=>void refresh()}><RefreshCw size={17}/> Refresh history</button>{overview.history.filter(x=>x.language===lang).map((h,i)=><article key={i} className="academy-history"><strong>{speakingTopics.find(t=>t.id===h.topic)?.[lang].title??h.topic}</strong><small>{h.date?new Date(h.date).toLocaleString():''}</small><span>Grammar: {stateLabel(h.grammar)} · Clarity: {stateLabel(h.clarity)} · Task: {stateLabel(h.task)}</span></article>)}{!overview.history.some(x=>x.language===lang)&&<p>No AI-reviewed lessons yet.</p>}<h3>Self-practised lessons</h3>{overview.practiced.filter(x=>x.language===lang).map(h=><div key={h.topic} className="academy-history"><strong>{speakingTopics.find(t=>t.id===h.topic)?.[lang].title??h.topic}</strong><small>{h.date?new Date(h.date).toLocaleDateString():''} · Self-reported</small></div>)}{!overview.practiced.some(x=>x.language===lang)&&<p>No self-practice saved yet.</p>}</section>:<>
  <section className="panel extra-panel"><div className="academy-levels" role="group" aria-label="Course level">{speakingLevels.map((l,i)=><button key={l} disabled={busy||saving} aria-pressed={currentLevel===l} onClick={()=>change(lang,i*10)}><strong>{l}</strong><small>{levelCount(l)}/10</small></button>)}</div><label>Choose a topic<select value={topic} disabled={busy||saving} onChange={e=>change(lang,Number(e.target.value))}>{speakingTopics.map((t,i)=><option key={t.id} value={i}>{t.number}. {t[lang].title}{done.has(t.id)?' ✓':''}</option>)}</select></label><div className="academy-lesson-head"><span>{selected.level} · Lesson {selected.number}/50</span><span>{modeLabel[selected.mode]}</span>{done.has(selected.id)&&<span><Check size={15}/> Practised</span>}</div><h2 lang={lang}>{lesson.title}</h2><p lang={lang}>{lesson.prompt}</p>
  {selected.mode==='conversation'||selected.mode==='interview'?<div className="academy-role"><MessageCircle size={23}/><div><strong>Scenario practice</strong><p>Imagine the other person is listening. Respond aloud in the target language. Use the model answer if you need help.</p></div></div>:null}
  <button className="button outline compact" disabled={busy} onClick={()=>setShowExample(v=>!v)}>{showExample?'Hide model answer':'Show model answer'}</button>{showExample&&<div className="extra-example"><BookOpen size={22}/><div><strong>Model answer</strong><p lang={lang}>{lesson.example}</p></div></div>}
  <div className="academy-listen"><label>Voice speed<select aria-label="Voice speed" value={speed} disabled={busy} onChange={e=>setSpeed(Number(e.target.value))}><option value={.7}>Slow · 0.7×</option><option value={.85}>Learning · 0.85×</option><option value={1}>Normal · 1×</option></select></label><button className="button outline" disabled={busy||!showExample} onClick={()=>listen()}><Volume2 size={18}/> Listen to example</button></div></section>
  <section className="panel extra-panel"><h2><AudioLines size={23}/> Your recording</h2><div className={'recording-dial'+(phase==='recording'?' recording-active':'')}><Mic size={36}/><strong>{String(seconds).padStart(2,'0')} / 30s</strong></div>
   <div className="academy-wave" aria-label={phase==='recording'?'Microphone input level':'Microphone idle'}>{meter.map((v,i)=><i key={i} style={{height:(5+Math.round(v*35))+'px'}}/>)}</div>{signal&&<p role="status">{signal}</p>}
   <p>Use fictional details. Recording stays in this tab unless you explicitly submit it for cloud AI. Listen back, practise again or mark the lesson as self-practised.</p>
   <div className="extra-actions">{phase==='recording'?<button className="button primary" onClick={stop}><Square size={18}/> Stop recording</button>:<button className="button primary" disabled={busy||saving} onClick={()=>void start()}><Mic size={18}/>{phase==='requesting'?'Opening microphone…':phase==='encoding'?'Preparing recording…':recording?'Record again':'Start recording'}</button>}{recording&&<button className="button outline" disabled={busy||saving} onClick={clear}>Discard recording</button>}</div>
   {url&&<audio controls src={url} aria-label="Your recording" preload="metadata"/>}
   {recording&&<button className="button outline" disabled={busy||saving||practiced.has(selected.id)} onClick={()=>void savePractice()}><Check size={18}/>{practiced.has(selected.id)?'Self-practice saved':saving?'Saving…':'Mark self-practised'}</button>}
   {notice&&<p role="status">{notice}</p>}{issue&&<p role="alert" className="inline-error">{issue}</p>}
   <div className="academy-consent"><strong>Cloud AI feedback</strong>{provider==='enabled'?<><p>Available for eligible adults. Audio is sent to Google Gemini for analysis. The provider may retain data under its terms. Brahmastra saves only lesson progress and qualitative states, not audio or transcripts.</p><label><input type="checkbox" checked={adult} disabled={busy} onChange={e=>setAdult(e.target.checked)}/> I am 18 or older.</label><label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> I agree to send this recording to Gemini and have not included personal or sensitive information.</label><a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Provider terms</a><button className="button primary" disabled={!recording||busy||!adult||!consent||overview.used>=5} onClick={()=>void coach()}><Sparkles size={18}/>{phase==='checking'?'AI is listening…':'Check with AI'}</button></>:<><p>{provider==='checking'?'Checking cloud AI availability…':providerReason==='connection'?'Could not check cloud availability. Reconnect and retry; local practice still works.':providerReason==='configuration_required'?'Cloud feedback is not configured with its dedicated approved project key. You can still use all lessons, recording and self-practice.':'Cloud feedback is disabled until the app operator confirms the provider’s audience eligibility and paid audio-data terms. You can still use all lessons, recording and self-practice.'}</p><button className="button outline compact" disabled={busy||provider==='checking'} onClick={()=>void checkProvider()}>Check availability</button></>}</div><small>AI feedback is approximate, not a certified pronunciation assessment. Regional accents are welcome.</small>
   <div className="academy-device"><button type="button" className="button outline compact" aria-expanded={deviceDetails} onClick={()=>setDeviceDetails(v=>!v)}>{deviceDetails?'Hide device check':'Device compatibility check'}</button>{deviceDetails&&<div className="extra-feedback"><strong>Browser capabilities (not a physical microphone test)</strong><p>Secure page: {window.isSecureContext?'Available':'HTTPS required'} · Microphone API: {typeof navigator.mediaDevices?.getUserMedia==='function'?'Available':'Unavailable'} · Recorder: {typeof MediaRecorder!=='undefined'?'Available':'Unavailable'}</p><p>Recording format: {preferredRecorderMime()||'Browser default'} · Read-aloud: {'speechSynthesis'in window?'Supported (voice availability varies)':'Unavailable'}</p><p>{recording?'A local WAV was created. Play it to check the actual sound.':'Record a short sentence, stop, then listen back to confirm sound quality.'}</p><small>This device check does not send audio or device information to Gemini.</small></div>}</div>
  </section>
  {feedback&&<section className="panel extra-panel" aria-live="polite"><h2><CheckCircle2 size={22}/> {feedback.understandable?'Your speaking feedback':'Try another recording'}</h2><div className="academy-correction"><div><small>What AI heard (approximate)</small><p lang={lang}>{feedback.transcript||'No clear transcript'}</p></div><div><small>Suggested correction</small><p lang={lang}>{feedback.corrected||feedback.example}</p></div></div><div className="extra-feedback"><strong>What worked</strong><p lang={lang}>{feedback.strength}</p><strong>Grammar · {stateLabel(feedback.grammarState)}</strong><p lang={lang}>{feedback.grammar}</p><strong>Clarity · {stateLabel(feedback.clarityState)}</strong><p lang={lang}>{feedback.clarity}</p><strong>Pronunciation observation</strong><p lang={lang}>{feedback.pronunciation}</p><strong>One improvement</strong><p lang={lang}>{feedback.improve}</p><strong>Try this example</strong><p lang={lang}>{feedback.example}</p><strong>Next exercise</strong><p lang={lang}>{feedback.practice}</p><strong>Follow-up question</strong><p lang={lang}>{feedback.nextQuestion}</p></div><div className="extra-actions"><button className="button outline" onClick={()=>listen(feedback.corrected||feedback.example)}><Headphones size={17}/> Hear correction</button><button className="button outline" onClick={clear}><RefreshCw size={17}/> Practise again</button></div></section>}
  <button className="button primary academy-next" disabled={busy||saving||topic===49} onClick={()=>change(lang,topic+1)}>Next lesson <ChevronRight size={18}/></button>
  </>}
 </div>;
}
