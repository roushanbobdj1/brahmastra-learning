import { useEffect, useRef, useState } from 'react';
import { getLevelOverview, type LevelOverview, beginWeakRevision,answerWeakRevision,type WeakRevision } from './levelPath';
import { message } from './ui';
import { PracticeQuestion,type PracticeResponse } from './PracticeQuestion';

export function LevelPathSummary({openPractice}:{openPractice:()=>void}){
  const [overview,setOverview]=useState<LevelOverview|null>(null);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState<WeakRevision|null>(null);
  const [busy,setBusy]=useState(false);
  const running=useRef(false);
  async function run(task:()=>Promise<void>){if(running.current)return;running.current=true;setBusy(true);setError('');
    try{await task();}catch(e){setError(message(e));}finally{running.current=false;setBusy(false);}}
  async function startRevision(){await run(async()=>{const next=await beginWeakRevision();setRevision(next);if(!next)setError('No reviewed question is available for this weak topic yet.');});}
  function answerRevision(value:PracticeResponse){if(!revision)return;void run(async()=>{const feedback=await answerWeakRevision(revision.id,value);setRevision({...revision,feedback});});}
  function finishRevision(){void run(async()=>{setRevision(null);setOverview(await getLevelOverview());});}
  useEffect(()=>{let alive=true;void getLevelOverview().then(value=>{if(alive)setOverview(value);})
    .catch(failure=>{if(alive)setError(message(failure));});return()=>{alive=false;};},[]);
  if(!overview)return <section className="panel" role="status">{error||'Loading your level…'}</section>;
  if(revision)return <><button className="button outline" disabled={busy} onClick={finishRevision}>Return to progress</button>
    <PracticeQuestion key={revision.id} item={revision.item} index={0} total={1} answered={revision.feedback?1:0} context="Weak topic revision"
      feedback={revision.feedback??undefined} busy={busy} error={error} check={answerRevision} next={finishRevision}/></>;
  const progress=Math.min(500,Math.max(0,overview.level-1));
  return <section className="panel study-focus">
    <h1>{overview.category} · Level {overview.level}</h1>
    <p>{overview.masterPlus?'Master Plus':`Level ${overview.categoryLevel} of 100 in ${overview.category}`}</p>
    <progress value={progress} max={500} aria-label="Position in initial 500-level path"/>
    <p>{progress}/500 path position · {overview.stats.passed} levels passed in this system</p>
    <p>Accuracy {overview.stats.accuracy===null?'Not available yet':overview.stats.accuracy+'%'} · {overview.stats.answered} answers</p>
    {overview.mappedLevel>1&&<p>Starting point mapped from your previous learning: Level {overview.mappedLevel}.</p>}
    <p>20 questions · 16 correct to pass. Both languages require 8 correct each.</p>
    {overview.attempt?.finished&&<p>Last attempt: {overview.attempt.score}/20 · {overview.attempt.passed?'Passed':'Try again'}</p>}
    <p>Next Level {overview.nextLevel}: {overview.nextReady?'Ready when you pass':'Preparing'}</p>
    {overview.weakTopics.length>0&&<div><h2>Automatic weak topic revision</h2>{overview.weakTopics.map(topic=><details key={topic.language+topic.skill}>
      <summary lang={topic.language}>{topic.skill} · {topic.correct}/{topic.seen}</summary>
      {topic.last_feedback&&<div><p>{topic.last_feedback.rule}</p><p>{topic.last_feedback.explanation}</p>{topic.last_feedback.examples?.map((e,i)=><p key={i}>{e}</p>)}<p>{topic.last_feedback.trick}</p></div>}
    </details>)}<button className="button outline" disabled={busy} onClick={()=>void startRevision()}>Revise weak topic</button></div>}
    {!overview.ready&&<p>{overview.generationStatus==='quota_wait'?'Question generation is waiting for quota. Your progress is saved.':overview.generationStatus==='paused'?'Question preparation is paused.':'This level is being prepared.'}</p>}
    {error&&<p role="alert">{error}</p>}
    <button className="button primary" onClick={openPractice} disabled={!overview.ready&&!overview.attempt}>Open practice</button>
  </section>;
}
