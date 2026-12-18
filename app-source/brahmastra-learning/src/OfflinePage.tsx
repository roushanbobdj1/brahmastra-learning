import { OfflineLevel } from './OfflineLevel';
import { UiText } from './learnerLanguage';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Cloud, CloudDownload, FilePenLine, Gamepad2, Globe, HardDrive, Newspaper, RefreshCw, Sparkles, Trophy, Wifi, WifiOff } from 'lucide-react';
import { words as starterWords, type Word } from './journey';
import { applicationCount, applicationLesson, type ApplicationLanguage } from '../supabase/functions/_shared/application-course';
import { playSound } from './appSound';
import { message } from './ui';
import { cloudActivity, downloadOfflinePack, forgetOfflineOwner, guestOwner, makeActivity, readOffline, removePack, saveActivity, saveDraft, syncOffline, type Activity, type Exercise, type OfflineKind, type OfflinePack } from './offlineStore';
import { grammarExercises, grammarRound, vocabularyExercises } from './offlineExercises';
import './offline.css';
import { useOnline } from './useOnline';

type Round = {key:string;title:string;kind:OfflineKind;items:Exercise[]};
function roundKey(){return crypto.randomUUID();}
export function OfflinePage({ owner, vocabulary=[], onBack, allowDownload=false, standalone=false,levelPath=false }: {owner:string;vocabulary?:Word[];onBack:()=>void;allowDownload?:boolean;standalone?:boolean;levelPath?:boolean}) {
  const online=useOnline();
  const [pack,setPack]=useState<OfflinePack|undefined>();
  const [activity,setActivity]=useState<Activity[]>([]);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [remoteCount,setRemoteCount]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [issue,setIssue]=useState('');
  const [notice,setNotice]=useState('');
  const [tab,setTab]=useState<'home'|'words'|'grammar'|'knowledge'|'writing'|'history'>('home');
  const [query,setQuery]=useState('');
  const [language,setLanguage]=useState<'en'|'hi'>('en');
  const [round,setRound]=useState<Round|null>(null);
  const [article,setArticle]=useState('');
  const [writingLang,setWritingLang]=useState<ApplicationLanguage>('en');
  const [level,setLevel]=useState(1);
  const [text,setText]=useState('');
  const [storageAvailable,setStorageAvailable]=useState(true);
  const guest=owner===guestOwner;
  const draftKey=writingLang+':'+level;
  const lesson=applicationLesson(level,writingLang);
  async function refresh(){
    try{const data=await readOffline(owner);setPack(data.pack);setActivity(data.activity);setDrafts(data.drafts);setStorageAvailable(true);}
    catch(error){setIssue(message(error));setStorageAvailable(false);}
    finally{setLoading(false);}
  }
  useEffect(()=>{
    let live=true;
    const load=()=>{void readOffline(owner).then(data=>{if(live){setPack(data.pack);setActivity(data.activity);setDrafts(data.drafts);setStorageAvailable(true);}}).catch(error=>{if(live){setIssue(message(error));setStorageAvailable(false);}}).finally(()=>{if(live)setLoading(false);});};
    const changed=(event:Event)=>{if((event as CustomEvent).detail===owner)load();};
    load();window.addEventListener('brahmastra-offline-change',changed);
    return()=>{live=false;window.removeEventListener('brahmastra-offline-change',changed);};
  },[owner]);
  useEffect(()=>{setText(drafts[draftKey]??'');},[draftKey,loading]);
  useEffect(()=>{
    if(!online||guest)return;
    let live=true;
    syncOffline(owner).then(()=>cloudActivity(owner)).then(n=>{if(live)setRemoteCount(n);}).catch(error=>{if(live)setIssue('Sync pending: '+message(error));});
    return()=>{live=false;};
  },[online,owner,guest]);
  const pending=activity.filter(a=>!a.synced).length;
  const bank=pack?.words.length?pack.words:vocabulary.length?vocabulary:starterWords;
  const filtered=useMemo(()=>bank.filter(w=>(w.en+' '+w.hi).toLocaleLowerCase().includes(query.toLocaleLowerCase())).slice(0,120),[bank,query]);
  const selectedArticle=pack?.knowledge.find(a=>a.id===article);
  const size=pack?new Blob([JSON.stringify(pack)]).size:0;
  const formatSize=(n:number)=>n<1024*1024?Math.max(1,Math.round(n/1024))+' KB':(n/(1024*1024)).toFixed(1)+' MB';
  function start(kind:OfflineKind,title:string,items:Exercise[]){
    if(!items.length){setNotice('No questions are available in this pack yet.');return;}
    setRound({key:roundKey(),kind,title,items});setNotice('');setIssue('');playSound('start');
    window.scrollTo({top:0,behavior:'smooth'});
  }
  async function download(){
    setBusy(true);setIssue('');setNotice('');
    try{
      const {loadVocabulary}=await import('./journey');
      const bankToSave=await loadVocabulary('all');
      const data=await downloadOfflinePack(owner,bankToSave);setPack(data);setNotice('Download complete. You can disconnect now.');
    }catch(error){setIssue(message(error));}finally{setBusy(false);}
  }
  async function sync(){
    setBusy(true);setIssue('');
    try{const n=await syncOffline(owner);setRemoteCount(await cloudActivity(owner));await refresh();setNotice(n?'Synced '+n+' activities.':'Your offline activity is up to date.');}
    catch(error){setIssue('Sync pending: '+message(error));}finally{setBusy(false);}
  }
  async function complete(kind:OfflineKind,label:string,score:number,total:number,id?:string){
    const event=makeActivity(kind,label,score,total);if(id)event.activity_id=id;
    await saveActivity(owner,event);await refresh();
    if(online&&!guest)void syncOffline(owner).then(()=>cloudActivity(owner)).then(setRemoteCount).catch(error=>setIssue('Saved locally; sync pending: '+message(error)));
  }
  async function draftSave(){
    setBusy(true);setIssue('');
    try{await saveDraft(owner,draftKey,text);setDrafts(d=>({...d,[draftKey]:text}));setNotice('Draft saved on this device.');}
    catch(error){setIssue(message(error));}finally{setBusy(false);}
  }
  const navigate=(next:typeof tab)=>{setTab(next);setRound(null);setNotice('');setArticle('');};
  return <main className={'offline-hub'+(standalone?' offline-standalone':'')}>
    <header className="offline-top"><button className="button outline compact" onClick={onBack}><ArrowLeft size={17}/> {<UiText text={standalone?'Online app':'Back to app'}/>}</button><span className={'offline-status '+(online?'connected':'disconnected')}>{online?<Wifi size={16}/>:<WifiOff size={16}/>} {<UiText text={online?'Connected':'Offline mode'}/>}</span></header>
    <section className="offline-hero"><div><span className="offline-kicker"><Sparkles size={16}/> <UiText text={"LEARN ANYWHERE"}/></span><h1><UiText text={"Offline Learning Hub"}/></h1><p><UiText text={"Keep learning even without internet. Practice at your own pace, then sync your activity when you reconnect."}/></p></div><div className="offline-mascot" aria-hidden="true"><BookOpen size={61} strokeWidth={2.5}/><span>✦</span><b>•‿•</b></div></section>
    {guest&&<p className="offline-note"><UiText text={"Guest practice uses built-in lessons. Sign in online to download more content and sync your account history."}/></p>}
    {issue&&<div className="offline-error" role="alert">{issue}</div>}
    {notice&&<div className="offline-success" role="status"><CheckCircle2 size={18}/>{notice}</div>}
    {round?<OfflineRound key={round.key} round={round} onBack={()=>setRound(null)} finish={(score,total)=>complete(round.kind,round.title,score,total,round.key)} />:<>
      <nav className="offline-tabs" aria-label="Offline learning sections">{(['home','words','grammar','knowledge','writing','history'] as const).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>navigate(t)}>{<UiText text={({home:'Downloads',words:'Words',grammar:'Grammar',knowledge:'GK & skills',writing:'Writing',history:'My activity'})[t]}/>}</button>)}</nav>
      {tab==='home'&&<>
        <OfflineLevel owner={owner} online={online} allowPrepare={allowDownload&&levelPath}/>
        <div className="offline-stats"><div><CloudDownload size={21}/><strong>{<UiText text={pack?formatSize(size):'Starter'}/>}</strong><small>{<UiText text={pack?'Downloaded content':'Built-in content'}/>}</small></div><div><Trophy size={21}/><strong>{activity.length}</strong><small><UiText text={"Local activities"}/></small></div><div><Cloud size={21}/><strong>{guest?'Local':pending}</strong><small>{<UiText text={guest?'Guest only':'Pending sync'}/>}</small></div></div>
        <section className="panel offline-download"><div className="offline-heading"><HardDrive size={25}/><div><h2><UiText text={"Offline downloads"}/></h2><p>{<UiText text={pack?'Saved '+new Date(pack.downloadedAt).toLocaleString():'Download up to seven available days of learning content.'}/>}</p></div></div>
          <div className="offline-pack-summary"><span><Check size={16}/> {bank.length} vocabulary words</span><span><Check size={16}/> {grammarExercises.length} grammar questions</span><span><Check size={16}/> {applicationCount} writing examples per language</span><span>{pack?<Check size={16}/>:<CloudDownload size={16}/>} {pack?.days.length??0} daily editions · {pack?.knowledge.length??0} GK lessons</span><span><Newspaper size={16}/> {pack?.news.length??0} archived news sets · {pack?.quizzes.length??0} quiz sets</span></div>
          <p className="offline-note">Download archived quizzes only, not today's ranked answer keys. Downloads are stored on this device; browser storage can be cleared or evicted. Do not enable private drafts on a shared device.</p>
          <div className="offline-actions"><button className="button primary" disabled={busy||loading||!storageAvailable||!online||!allowDownload||guest} onClick={()=>void download()}><CloudDownload size={18}/> {<UiText text={busy?'Working…':pack?'Update pack':'Download pack'}/>}</button>
          {pack&&<button className="button outline" disabled={busy} onClick={()=>{if(window.confirm('Remove downloaded content? Your activity and drafts will stay saved.'))void removePack(owner).then(refresh).catch(error=>setIssue(message(error)));}}><UiText text={"Remove pack"}/></button>}
          {pack&&!guest&&<button className="text-button" onClick={()=>{forgetOfflineOwner();setNotice('Automatic offline account access disabled until you download again.');}}><UiText text={"Forget offline access on this device"}/></button>}</div>
        </section>
        <section className="offline-grid">
          <button className="offline-tile mint" onClick={()=>navigate('words')}><BookOpen/><strong><UiText text={"Vocabulary"}/></strong><span><UiText text={"English + हिन्दी flashcards"}/></span><ArrowRight size={18}/></button>
          <button className="offline-tile purple" onClick={()=>navigate('grammar')}><Sparkles/><strong><UiText text={"Grammar practice"}/></strong><span><UiText text={"Learn with quick examples"}/></span><ArrowRight size={18}/></button>
          <button className="offline-tile peach" onClick={()=>start('game','Word match game',vocabularyExercises(bank,language,Date.now()))}><Gamepad2/><strong><UiText text={"Word match game"}/></strong><span><UiText text={"Play and earn a practice score"}/></span><ArrowRight size={18}/></button>
          <button className="offline-tile blue" onClick={()=>navigate('writing')}><FilePenLine/><strong><UiText text={"Writing lab"}/></strong><span><UiText text={"Read samples and save drafts"}/></span><ArrowRight size={18}/></button>
        </section>
        <section className="panel offline-archive"><h2><UiText text={"Revision packs"}/></h2><p><UiText text={"Unranked practice only. Completed activity syncs to your personal history."}/></p>
          {pack?.quizzes.map(q=><button key={'quiz'+q.day} className="offline-archive-row" onClick={()=>start('quiz_revision','Quiz revision '+q.day,q.questions)}><BookOpen size={20}/><span><UiText text={"Quiz ·"}/> {q.day}<small>{q.questions.length} questions</small></span><ArrowRight size={18}/></button>)}
          {pack?.news.map(q=><button key={'news'+q.day} className="offline-archive-row" onClick={()=>start('news_revision','News revision '+q.day,language==='hi'&&q.hindi?q.hindi:q.questions)}><Newspaper size={20}/><span><UiText text={"Current Affairs ·"}/> {q.day}<small>{q.questions.length} archived questions</small></span><ArrowRight size={18}/></button>)}
          {!pack?.quizzes.length&&!pack?.news.length&&<p><UiText text={"No archived sets downloaded yet. Download a pack when connected."}/></p>}
        </section>
      </>}
      {tab==='words'&&<section className="panel offline-list"><h2><UiText text={"Vocabulary flashcards"}/></h2><div className="offline-actions"><select aria-label="Practice direction" value={language} onChange={e=>setLanguage(e.target.value as 'en'|'hi')}><option value="en"><UiText text={"English → Hindi"}/></option><option value="hi"><UiText text={"हिन्दी → English"}/></option></select><button className="button primary" onClick={()=>start('words','Vocabulary practice',vocabularyExercises(bank,language,Date.now()))}><UiText text={"Practice words"}/> <ArrowRight size={18}/></button></div><label><UiText text={"Search downloaded words"}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search English or Hindi"/></label>{filtered.map(w=><details key={w.id} className="offline-word"><summary><strong>{w.en}</strong><span>{w.hi}</span></summary><p>{w.example}</p></details>)}<small><UiText text={"Showing"}/> {filtered.length} matching words (up to 120 at a time).</small></section>}
      {tab==='grammar'&&<section className="panel offline-list"><h2><UiText text={"English & Hindi grammar"}/></h2><button className="button primary" onClick={()=>start('grammar','Grammar practice',grammarRound(Date.now()))}><UiText text={"Start 10-question practice"}/> <ArrowRight size={18}/></button>{grammarExercises.map((q,i)=><details key={i} className="offline-word"><summary>{q.prompt}</summary><p><strong>{q.options[q.answer]}</strong> — {q.explanation}</p></details>)}</section>}
      {tab==='knowledge'&&<section className="panel offline-list"><h2><UiText text={"Downloaded GK & skills"}/></h2>{selectedArticle?<><button className="text-button" onClick={()=>setArticle('')}><ArrowLeft size={16}/> <UiText text={"All lessons"}/></button><h3>{selectedArticle.title}</h3><p>{selectedArticle.summary}</p>{selectedArticle.paragraphs?.map((p,i)=><p key={i}>{p}</p>)}<p>{selectedArticle.action}</p>{selectedArticle.sourceTitle&&<small>{selectedArticle.sourceTitle}</small>}<button className="button primary" disabled={busy||activity.some(a=>a.kind==='knowledge'&&a.label===selectedArticle.title.slice(0,160))} onClick={()=>{setBusy(true);void complete('knowledge',selectedArticle.title,1,1).then(()=>setNotice('Lesson saved to your offline activity.')).catch(error=>setIssue(message(error))).finally(()=>setBusy(false));}}><Check size={18}/> <UiText text={"Mark as read"}/></button></>:pack?.knowledge.length?pack.knowledge.map(a=><button className="offline-archive-row" key={a.id} onClick={()=>setArticle(a.id)}><Globe size={20}/><span>{a.title}<small>{a.category}</small></span><ArrowRight size={18}/></button>):<p><UiText text={"Download a learning pack to read GK and skills lessons offline."}/></p>}</section>}
      {tab==='writing'&&lesson&&<section className="panel offline-list"><h2><UiText text={"Writing lab"}/></h2><p><UiText text={"Read any example for revision, save your own draft. AI evaluation and official course unlocking require internet."}/></p><div className="offline-actions"><select aria-label="Writing language" value={writingLang} onChange={e=>{if(text===(drafts[draftKey]??'')||window.confirm('Discard unsaved edits?'))setWritingLang(e.target.value as ApplicationLanguage);}}><option value="en"><UiText text={"English"}/></option><option value="hi">हिन्दी</option></select><select aria-label="Writing lesson" value={level} onChange={e=>{if(text===(drafts[draftKey]??'')||window.confirm('Discard unsaved edits?'))setLevel(Number(e.target.value));}}>{Array.from({length:applicationCount},(_,i)=><option key={i} value={i+1}>{i+1}. {applicationLesson(i+1,writingLang)?.title ?? ('Lesson '+(i+1))}</option>)}</select></div><h3>{lesson.title}</h3><p>{lesson.guidance}</p><pre className="offline-example">{lesson.body}</pre><label><UiText text={"Practice scenario:"}/> {lesson.scenario}<textarea rows={8} maxLength={6000} value={text} onChange={e=>setText(e.target.value)} placeholder="Write your application here…"/></label><button className="button primary" disabled={busy||!storageAvailable} onClick={()=>void draftSave()}><Check size={18}/> <UiText text={"Save draft locally"}/></button><small>{text===(drafts[draftKey]??'')?'Saved / no unsaved edits':'Unsaved edits — save before leaving'}</small></section>}
      {tab==='history'&&<section className="panel offline-list"><h2><UiText text={"My offline activity"}/></h2><p>{guest?'Guest activities stay on this device.':'Practice history syncs separately from ranked quizzes and official course levels.'}</p>{!guest&&<><div className="offline-actions"><button className="button primary" disabled={!online||busy} onClick={()=>void sync()}><RefreshCw size={18}/> <UiText text={"Sync now"}/></button><span>{remoteCount===null?'Cloud count unavailable':remoteCount+' activities in cloud'} · {pending} pending</span></div></>}{activity.slice(0,100).map(a=><div key={a.activity_id} className="offline-archive-row"><Trophy size={19}/><span>{a.label}<small>{new Date(a.completed_at).toLocaleString()} · {a.synced?'Synced':guest?'Local':'Pending'}</small></span><strong>{a.score}/{a.total}</strong></div>)}{!activity.length&&<p><UiText text={"Complete an exercise to start your offline activity history."}/></p>}</section>}
    </>}
    <footer className="offline-foot"><UiText text={"Ranked quizzes, live leaderboards, latest news, sign-in and AI evaluation remain online only."}/></footer>
  </main>;
}
function OfflineRound({round,onBack,finish}:{round:Round;onBack:()=>void;finish:(score:number,total:number)=>Promise<void>}) {
  const [index,setIndex]=useState(0),[answers,setAnswers]=useState<number[]>([]);
  const [saved,setSaved]=useState(false),[busy,setBusy]=useState(false),[issue,setIssue]=useState('');
  const q=round.items[index];const selected=answers[index];const done=answers.length===round.items.length;
  const score=answers.filter((a,i)=>a===round.items[i].answer).length;
  async function save(){
    setBusy(true);setIssue('');
    try{await finish(score,round.items.length);setSaved(true);playSound('finish');}catch(error){setIssue(message(error));}finally{setBusy(false);}
  }
  useEffect(()=>{if(done&&!saved)void save();},[done]);
  return <section className="panel offline-round"><button className="text-button" onClick={()=>{if(done||window.confirm('Leave this unfinished practice?'))onBack();}}><ArrowLeft size={16}/> <UiText text={"Back to hub"}/></button><h2>{round.title}</h2><span className="offline-note"><UiText text={"Unranked practice ·"}/> {index+1}/{round.items.length}</span><div className="progress-bar"><i style={{width:(answers.length/round.items.length*100)+'%'}}/></div>
    {done&&saved?<div className="offline-result"><Trophy size={48}/><h2>{score}/{round.items.length}</h2><p><UiText text={"Great work! Activity saved."}/></p><button className="button primary" onClick={onBack}><UiText text={"Back to downloads"}/></button></div>:<><h3>{q.prompt}</h3><div className="offline-options">{q.options.map((option,i)=><button key={i} disabled={selected!==undefined} className={selected!==undefined&&i===q.answer?'right':selected===i?'wrong':''} onClick={()=>{setAnswers(a=>[...a,i]);playSound(i===q.answer?'correct':'wrong');}}>{String.fromCharCode(65+i)}. {option}</button>)}</div>{selected!==undefined&&<div className="offline-feedback">{q.explanation}</div>}{issue&&<p role="alert">{issue}</p>}{done?<button className="button primary" disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Retry saving activity'}</button>:<button className="button primary" disabled={selected===undefined} onClick={()=>setIndex(i=>i+1)}><UiText text={"Next"}/> <ArrowRight size={18}/></button>}</>}
  </section>;
}
