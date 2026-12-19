import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { PracticeQuestion, type PracticeResponse } from './PracticeQuestion';
import { answerLevel, beginLevel, getLevelOverview, submitLevel, type LevelOverview } from './levelPath';
import { message } from './ui';
import { useUiText } from './learnerLanguage';
import { playSound } from './appSound';
import './practice.css';

export function LevelPathPractice({language,onProgress}:{language:'en'|'hi'|'both';onProgress?:()=>void}) {
  const t=useUiText();
  const [overview,setOverview]=useState<LevelOverview|null>(null);
  const [position,setPosition]=useState(0);
  const [passedResult,setPassedResult]=useState<{level:number;score:number;total:number}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const action=useRef(false);
  const [retry, setRetry] = useState(0);
  const refresh = () => { setError(''); setRetry(value => value + 1); };
  useEffect(()=>{
    let alive=true;
    const timeout = window.setTimeout(() => {
      if (alive) setError(language === 'hi' ? 'अभ्यास लोड होने में समय लग रहा है। दोबारा कोशिश करें।' : 'Practice is taking longer than expected. Try again.');
    }, 15000);
    void getLevelOverview().then(value=>{if(alive){setError('');setOverview(value);const items=value.attempt?.items??[];const answers=value.attempt?.answers??{};const first=items.findIndex(q=>!answers[q.id]);setPosition(first<0?items.length:first);}})
    .catch(failure=>{if(alive)setError(message(failure));})
    .finally(()=>window.clearTimeout(timeout));
    return()=>{alive=false;window.clearTimeout(timeout);};
  },[retry,language]);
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
    if(!attempt||!item||answers[item.id]||action.current)return;
    action.current=true;setBusy(true);setError('');
    void answerLevel(attempt.id,item.id,value).then(feedback=>{
      setOverview(current=>current?.attempt?.id===attempt.id?{
        ...current,attempt:{...current.attempt!,answers:{...current.attempt!.answers,[item.id]:feedback}}
      }:current);
      playSound(feedback.correct?'correct':'wrong');
    }).catch(failure=>setError(message(failure))).finally(()=>{action.current=false;setBusy(false);});
  }
  if(!overview)return <section className="panel" role="status">{error||t('Loading level…')}{error&&<button className="button outline" onClick={refresh}>{t('Try again')}</button>}</section>;
  const plannedSize=overview.attemptSize??20;
  const label=`${t('Practice')} · ${t(overview.category)} · ${t('Level')} ${overview.level}${overview.masterPlus?' ('+t('Master Plus')+')':''}`;
  const assessment=t(overview.assessment==='mastery'?'Category mastery test':overview.assessment==='revision'?'Revision test':'Grammar practice');
  if(passedResult)return <section className="panel practice-state"><h1>{t('Level')} {passedResult.level} · {t('Passed')}!</h1><p>{passedResult.score}/{passedResult.total} {t('correct')} · {t('Level')} {overview.level} {t('unlocked')}.</p><button className="button primary" onClick={()=>{setPassedResult(null);}}>{t('Continue')} <ArrowRight size={17}/></button></section>;
  if(!overview.ready&&(!attempt||attempt.finished))return <section className="panel practice-state"><h1>{label}</h1><p>{t(overview.generationStatus==='quota_wait'?'Generation quota is exhausted; your progress is saved.':overview.generationStatus==='paused'?'Question preparation is paused.':'This level is being prepared.')} {t('You can start when a complete reviewed set is ready for your selected language.')}</p><button className="button outline" onClick={refresh}>{t('Try again')}</button>{error&&<p role="alert">{error}</p>}</section>;
  if(!attempt||attempt.finished)return <section className="panel practice-state"><h1>{label}</h1>
    <p>{assessment}</p>
    {overview.ownerDraftRelease&&<p>{t('Owner draft edition · independent content review is pending.')}</p>}
    {!attempt?.finished&&(['en','hi'] as const).filter(l=>language==='both'||language===l).map(l=>{const lesson=overview.curriculum[l];return lesson&&<article key={l} lang={l}><h2>{lesson.topic}</h2><p>{lesson.rule}</p><p>{lesson.example}</p><small>{lesson.objective}</small></article>;})}
    <p>{attempt?.finished?(attempt.passed?`${t('Passed with')} ${attempt.score}/${items.length}. ${t(overview.nextReady?'Your next level is ready.':'The next level is not available yet.')}`:
      `${attempt.score}/${items.length}. ${t('Score at least')} ${Math.ceil(items.length*0.8)}/${items.length} ${t('to advance')}${attempt.items.some(q=>q.language==='hi')&&attempt.items.some(q=>q.language==='en')?', '+t('including at least 80% in each language'):''}. ${t('Retry with fresh questions.')}`):
      `${plannedSize} ${t('questions · 80% to pass')} · ${t('no daily limit')}.`}</p>
    <button className="button primary" disabled={busy} onClick={()=>void run(async()=>{const next=await beginLevel();playSound('start');return next;})}>{t(attempt?.passed?'Start next level':attempt?.finished?'Retry level':'Start level')} {attempt?.finished&&!attempt.passed?<RotateCcw size={17}/>:<ArrowRight size={17}/>}</button>
    {error&&<p role="alert" className="inline-error">{error}</p>}
  </section>;
  if(position>=items.length)return <section className="panel practice-state"><h1>{t('Level')} {overview.level} · {t('Complete')}</h1>
    <p>{items.length} {t('answers ready. Submit to see whether you advance.')}</p>
    <button className="button primary" disabled={busy} onClick={()=>void run(async()=>{const next=await submitLevel(attempt.id);playSound(next.level>overview.level?'pass':'retry');if(next.level>overview.level)setPassedResult({level:overview.level,score:Object.values(attempt.answers).filter(a=>a.correct).length,total:items.length});onProgress?.();return next;})}>{t('Submit level')} <Check size={17}/></button>
    {error&&<p role="alert" className="inline-error">{error}</p>}
  </section>;
  return <PracticeQuestion key={`${attempt.id}:${item.id}`} item={item} index={position} total={items.length}
    answered={Object.keys(answers).length} context={label+" · "+assessment} feedback={answers[item.id]} busy={busy}
    error={error} check={check} next={()=>{playSound('next');setPosition(value=>value+1);}}/>;
}
