import { useEffect, useState } from 'react';
import { getLevelOverview, type LevelOverview } from './levelPath';
import { message } from './ui';

export function LevelPathSummary({openPractice}:{openPractice:()=>void}){
  const [overview,setOverview]=useState<LevelOverview|null>(null);
  const [error,setError]=useState('');
  useEffect(()=>{let alive=true;void getLevelOverview().then(value=>{if(alive)setOverview(value);})
    .catch(failure=>{if(alive)setError(message(failure));});return()=>{alive=false;};},[]);
  if(!overview)return <section className="panel" role="status">{error||'Loading your level…'}</section>;
  return <section className="panel study-focus">
    <h1>{overview.category} · Level {overview.level}</h1>
    <p>{overview.masterPlus?`Master Plus ${overview.categoryLevel}`:
      `Level ${overview.categoryLevel} of 100 in ${overview.category}`}</p>
    <p>20 questions · 18 correct to pass. Both languages require 9 correct each.</p>
    {overview.attempt?.finished&&<p>Last attempt: {overview.attempt.score}/20 · {overview.attempt.passed?'Passed':'Try again'}</p>}
    {!overview.ready&&<p>This level is being prepared.</p>}
    <button className="button primary" onClick={openPractice} disabled={!overview.ready}>Open practice</button>
  </section>;
}
