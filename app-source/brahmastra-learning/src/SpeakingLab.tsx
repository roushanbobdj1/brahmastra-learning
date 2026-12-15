import { useEffect,useRef,useState } from 'react';
import { AudioLines,BookOpen,CheckCircle2,Mic,RefreshCw,Sparkles,Square,Volume2 } from 'lucide-react';
import { speakingTopics,validFeedback,type SpeakingLanguage,type SpeakingFeedback } from '../supabase/functions/_shared/speaking-lab-lessons';
import { supabase } from './api';
import { recordingToWav,wavBase64 } from './speakingAudio';
import './learning-extras.css';

export function SpeakingLab(){
 const [lang,setLang]=useState<SpeakingLanguage>('en'),[topic,setTopic]=useState(0);
 const [phase,setPhase]=useState<'idle'|'requesting'|'recording'|'encoding'|'checking'>('idle');
 const [seconds,setSeconds]=useState(0),[recording,setRecording]=useState<ArrayBuffer|null>(null),[url,setUrl]=useState('');
 const [feedback,setFeedback]=useState<SpeakingFeedback|null>(null),[issue,setIssue]=useState('');
 const rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<number|undefined>(undefined),active=useRef(true);
 const lesson=speakingTopics[topic][lang],busy=phase!=='idle';
 function stopTracks(){stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;window.clearInterval(timer.current);}
 useEffect(()=>{active.current=true;return()=>{active.current=false;if(rec.current?.state==='recording')rec.current.stop();stopTracks();if('speechSynthesis'in window)window.speechSynthesis.cancel();};},[]);
 useEffect(()=>{if(!recording){setUrl('');return;}const u=URL.createObjectURL(new Blob([recording],{type:'audio/wav'}));setUrl(u);return()=>URL.revokeObjectURL(u);},[recording]);
 function change(language:SpeakingLanguage,index:number){setLang(language);setTopic(index);setRecording(null);setFeedback(null);setIssue('');setSeconds(0);if('speechSynthesis'in window)window.speechSynthesis.cancel();}
 function listen(){
   if(!('speechSynthesis'in window)){setIssue('Read-aloud is not available on this browser.');return;}
   window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(lesson.example);utterance.lang=lang==='hi'?'hi-IN':'en-IN';utterance.rate=.85;
   utterance.onerror=()=>{if(active.current)setIssue('The requested voice is not available on this device.');};window.speechSynthesis.speak(utterance);
 }
 function stop(){if(rec.current?.state==='recording')rec.current.stop();stopTracks();}
 async function start(){
   if(busy)return;
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){setIssue('Microphone recording is unavailable. Try a supported browser over HTTPS.');return;}
   setPhase('requesting');setIssue('');setFeedback(null);setRecording(null);setSeconds(0);
   try{
     if('speechSynthesis'in window)window.speechSynthesis.cancel();
     const media=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
     if(!active.current){media.getTracks().forEach(t=>t.stop());return;}
     stream.current=media;const recorder=new MediaRecorder(media);rec.current=recorder;const chunks:Blob[]=[];
     recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
     recorder.onerror=()=>{stopTracks();if(active.current){setPhase('idle');setIssue('Recording failed. Please try again.');}};
     recorder.onstop=async()=>{stopTracks();if(!active.current)return;setPhase('encoding');try{const wav=await recordingToWav(new Blob(chunks,{type:recorder.mimeType}));if(active.current)setRecording(wav);}catch(e){if(active.current)setIssue(e instanceof Error?e.message:'Recording could not be processed.');}finally{if(active.current)setPhase('idle');}};
     recorder.start();setPhase('recording');const began=Date.now();
     timer.current=window.setInterval(()=>{const s=Math.min(30,Math.floor((Date.now()-began)/1000));setSeconds(s);if(s>=30)stop();},250);
   }catch{stopTracks();if(active.current){setPhase('idle');setIssue('Microphone permission was denied or the microphone is unavailable.');}}
 }
 async function coach(){
   if(!recording||busy||!supabase)return;setPhase('checking');setIssue('');setFeedback(null);
   try{
     const {data,error}=await supabase.functions.invoke('speaking-lab',{body:{language:lang,topic:speakingTopics[topic].id,audio:wavBase64(recording)}});
     if(error){let reason='';try{reason=(await error.context?.json())?.error??'';}catch{/* generic error */}throw new Error(reason==='wait'?'Wait 60 seconds between AI checks. Maximum five requests per 24 hours.':reason==='busy'?'AI quota is busy. You can still listen to your recording.':reason==='auth'?'Sign in again to request AI feedback.':'AI feedback is unavailable. Your local recording is still here.');}
     if(!validFeedback(data?.feedback))throw new Error('AI feedback is unavailable.');
     if(active.current)setFeedback(data.feedback);
   }catch(e){if(active.current)setIssue(e instanceof Error?e.message:'AI feedback is unavailable.');}finally{if(active.current)setPhase('idle');}
 }
 return <div className="learning-extras speaking-lab"><header className="extra-hero extra-blue"><div><span className="extra-kicker"><Sparkles size={16}/> SPEAK WITH CONFIDENCE</span><h1>AI Speaking Lab</h1><p>Listen, record, listen back and get supportive AI coaching in English or Hindi.</p></div><span className="extra-mascot"><Mic size={42}/></span></header>
  <section className="panel extra-panel"><div className="segments" role="group" aria-label="Speaking language"><button disabled={busy} aria-pressed={lang==='en'} onClick={()=>change('en',topic)}>English</button><button disabled={busy} aria-pressed={lang==='hi'} onClick={()=>change('hi',topic)}>हिन्दी</button></div><label>Choose a topic<select value={topic} disabled={busy} onChange={e=>change(lang,Number(e.target.value))}>{speakingTopics.map((t,i)=><option key={t.id} value={i}>{t[lang].title}</option>)}</select></label><h2 lang={lang}>{lesson.title}</h2><p lang={lang}>{lesson.prompt}</p><div className="extra-example"><BookOpen size={22}/><div><strong>Example</strong><p lang={lang}>{lesson.example}</p></div></div><button className="button outline" disabled={busy} onClick={listen}><Volume2 size={18}/> Listen to example</button></section>
  <section className="panel extra-panel"><h2><AudioLines size={23}/> Your recording</h2><div className={'recording-dial'+(phase==='recording'?' recording-active':'')}><Mic size={36}/><strong>{String(seconds).padStart(2,'0')} / 30s</strong></div><p>Use fictional details. Recording stays in this tab until you choose Check with AI, which sends it to Gemini for feedback. Brahmastra does not save the audio. Maximum 5 AI checks per 24 hours.</p>
   <div className="extra-actions">{phase==='recording'?<button className="button primary" onClick={stop}><Square size={18}/> Stop recording</button>:<button className="button primary" disabled={busy} onClick={()=>void start()}><Mic size={18}/>{phase==='requesting'?'Opening microphone…':phase==='encoding'?'Preparing recording…':recording?'Record again':'Start recording'}</button>}{recording&&<button className="button outline" disabled={busy} onClick={()=>{setRecording(null);setFeedback(null);setSeconds(0);}}>Discard recording</button>}</div>
   {url&&<audio controls src={url} aria-label="Your recording" preload="metadata"/>}
   {recording&&<button className="button primary" disabled={busy} onClick={()=>void coach()}><Sparkles size={18}/>{phase==='checking'?'AI is listening…':'Check with AI'}</button>}
   {issue&&<p role="alert" className="inline-error">{issue}</p>}
   <small>AI coaching is approximate, not a certified pronunciation assessment. Regional accents are welcome.</small>
  </section>
  {feedback&&<section className="panel extra-panel" aria-live="polite"><h2><CheckCircle2 size={22}/> {feedback.understandable?'Your speaking feedback':'Try another recording'}</h2><div className="extra-feedback"><strong>What worked</strong><p lang={lang}>{feedback.strength}</p><strong>One improvement</strong><p lang={lang}>{feedback.improve}</p><strong>Try this example</strong><p lang={lang}>{feedback.example}</p><strong>Next exercise</strong><p lang={lang}>{feedback.practice}</p></div><button className="button outline" onClick={()=>{setFeedback(null);setRecording(null);setSeconds(0);}}><RefreshCw size={17}/> Practise again</button></section>}
 </div>;
}
