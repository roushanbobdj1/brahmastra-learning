import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { PracticeQuestion, type PracticeResponse } from './PracticeQuestion';
import { answerLevel, beginLevel, getLevelOverview, submitLevel, type LevelOverview } from './levelPath';
import { message } from './ui';
import './practice.css';

export function LevelPathPractice() {
  const [overview,setOverview]=useState<LevelOverview|null>(null);
  const [position,setPosition]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const action=useRef(false);
  useEffect(()=>{let alive=true;void getLevelOverview().then(value=>{if(alive)setOverview(value);})
    .catch(failure=>{if(alive)setError(message(failure));});return()=>{alive=false;};},[]);
  const attempt=overview?.attempt;
  const items=attempt?.items??[];
  const answers=attempt?.answers??{};
  const item=items[position];
  async function run(work:()=>Promise<LevelOverview>,advance=false){
    if(action.current)return;action.current=true;setBusy(true);setError('');
    try {const next=await work();setOverview(next);
      if(advance)setPosition(value=>value+1);else {
        const nextItems=next.attempt?.items??[];const nextAnswers=next.attempt?.answers??{};
        const first=nextItems.findIndex(question=>!nextAnswers[question.id]);
        setPosition(first<0?nextItems.length:first);
      }
    } catch(failure){setError(message(failure));}
    finally{action.current=false;setBusy(false);}
  }
  function check(value:PracticeResponse){
    if(!attempt||!item||action.current)return;
    action.current=true;setBusy(true);setError('');
    void answerLevel(attempt.id,item.id,value).then(feedback=>{
      setOverview(current=>current?.attempt?.id===attempt.id?{
        ...current,attempt:{...current.attempt!,answers:{...current.attempt!.answers,[item.id]:feedback}}
      }:current);
    }).catch(failure=>setError(message(failure))).finally(()=>{action.current=false;setBusy(false);});
  }
  if(!overview)return <section className="panel" role="status">{error||'Loading level…'}</section>;
  const label=`${overview.category} · Level ${overview.level}${overview.masterPlus?' (Master Plus)':''}`;
  if(!overview.ready)return <section className="panel practice-state"><h1>{label}</h1><p>This level is being prepared. You can start when all 20 reviewed questions are ready.</p></section>;
  if(!attempt||attempt.finished)return <section className="panel practice-state"><h1>{label}</h1>
    <p>{attempt?.finished?(attempt.passed?`Passed with ${attempt.score}/20. Your next level is ready.`:
      `${attempt.score}/20. Score at least 18/20 to advance${attempt.items.some(q=>q.language==='hi')&&attempt.items.some(q=>q.language==='en')?', including 9/10 in each language':''}. Retry the same questions in a new order.`):
      '20 questions · 90% to pass · no daily limit.'}</p>
    <button className="button primary" disabled={busy} onClick={()=>void run(beginLevel)}>{attempt?.passed?'Start next level':attempt?.finished?'Retry level':'Start level'} {attempt?.finished&&!attempt.passed?<RotateCcw size={17}/>:<ArrowRight size={17}/>}</button>
    {error&&<p role="alert" className="inline-error">{error}</p>}
  </section>;
  if(position>=items.length)return <section className="panel practice-state"><h1>Level {overview.level} complete</h1>
    <p>Submit your 20 answers to see whether you advance.</p>
    <button className="button primary" disabled={busy} onClick={()=>void run(()=>submitLevel(attempt.id))}>Submit level <Check size={17}/></button>
    {error&&<p role="alert" className="inline-error">{error}</p>}
  </section>;
  return <PracticeQuestion key={`${attempt.id}:${item.id}`} item={item} index={position} total={20}
    answered={Object.keys(answers).length} context={label} feedback={answers[item.id]} busy={busy}
    error={error} check={check} next={()=>setPosition(value=>value+1)}/>;
}
