import { UiText, useUiText } from './learnerLanguage';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { studyRpc } from './study';
import { message } from './ui';
import { PencilSticker, PracticeQuestion, type PracticeResponse } from './PracticeQuestion';
import './practice.css';
import { playPracticeSound, type PracticeCue } from './practiceSound';
import { recordAnswerTiming } from './practiceTiming';

export type PracticeItem = {
  id: string; type: 'mcq' | 'fill' | 'matching' | 'arrangement' | 'translation' | 'meaning';
  language: 'en' | 'hi'; prompt: string; options?: string[]; learning_note?: string; skill?:string; format?:string;
  left?: string[]; right?: string[]; tiles?: string[]; passage?: string;
};
export type Feedback = { correct: boolean; solution?: unknown; explanation: string; revision: string; rule?: string; rule_usage?: string; method?: string; examples?: string[]; common_mistake?: string; trick?: string; note?: string };
export type PracticeOverview = {
  placed: boolean; step: number; level: string; today: string; last_advanced: string | null;
  learning_day?: number; completed_days?: number; replacement_pending?: boolean;
  pace?: {minutes:number;daily_steps:number;passed_today:number;remaining_steps:number;carry_minutes:number;next_mastery:boolean;locked:boolean;estimated_days:number};
  placement: null | { items: PracticeItem[]; answers: Record<string,Feedback>; score: number | null; result_level: string | null };
  attempt: null | { id: string; step: number; started_on?: string; mastery?:boolean; items: PracticeItem[]; answers: Record<string,Feedback>;
    score: number | null; passed: boolean | null; finished: boolean };
};

export function Practice({ overview, reload, onAnswer, onAnswerActivity, placement = false }: {
  overview: PracticeOverview; reload: () => Promise<void>; onAnswer?: (attemptId:string,questionId:string,feedback:Feedback)=>void;
  onAnswerActivity?: (delta:1|-1)=>void; placement?: boolean;
}) {
  const t=useUiText();
  const [busy, setBusy] = useState(false);
  const [celebration, setCelebration] = useState<{ score: number; total: number; mastery: boolean } | null>(null);
  // Ref locks the action synchronously, including two taps before React repaints.
  const actionInFlight = useRef(false);
  const sounded=useRef(new Set<string>());
  const sound=(cue:PracticeCue)=>playPracticeSound(cue);
  const [error, setError] = useState('');
  const active = placement ? overview.placement : overview.attempt;
  const pace=overview.pace;
  const remaining=pace?.remaining_steps??(overview.last_advanced===overview.today?0:1);
  const mastery=!placement&&(overview.attempt&&!overview.attempt.finished?overview.attempt.mastery:pace?.next_mastery);
  const items = active?.items ?? [];
  const answers = active?.answers ?? {};
  const [position, setPosition] = useState(() => {
    const first = items.findIndex(item => !answers[item.id]);
    return first < 0 ? items.length : first;
  });
  const sessionKey = placement ? `placement:${items[0]?.id ?? ''}` : `practice:${overview.attempt?.id ?? ''}`;
  useEffect(() => {
    const first = items.findIndex(item => !answers[item.id]);
    setPosition(first < 0 ? items.length : first);
  }, [sessionKey]);
  const index = position;
  const current = items[index];
  const feedback = current && answers[current.id];


  async function run(action: () => Promise<unknown>, refresh = true, answering = false) {
    if(actionInFlight.current)return;
    actionInFlight.current=true;
    if(answering)onAnswerActivity?.(1);
    setBusy(true); setError('');
    try { await action(); if(refresh)await reload(); }
    catch (failure) { setError(message(failure)); }
    finally {
      actionInFlight.current=false;
      if(answering)onAnswerActivity?.(-1);
      setBusy(false);
      setCelebration(null);
    }
  }
  if (celebration) return <PracticeStage
    title={t(celebration.mastery ? 'Level mastered!' : 'Step passed')}
    description={`${celebration.score}/${celebration.total} ${t('correct')}`}
    celebrating/>;
  if (!placement && overview.step > 150) return <PracticeStage
    title={t('Practice path complete')} description={t('You’ve passed all your assigned steps.')}/>;
  if (!placement && overview.replacement_pending) return <PracticeStage title={t('Saved practice is temporarily unavailable')} description={t('Your previous answers are safe. Please try again when the question bank is available.')}>
    <button className="button practice-start" disabled={busy} onClick={()=>void run(reload,false)}>{t('Try again')}</button>
  </PracticeStage>;
  if (!active) return <PracticeStage title={t(placement ? 'Level check' : mastery?'Level mastery check':'Today’s practice')}
    description={placement ? t('Answer 10 questions at your selected level. Your work is saved across devices.')
      : `${t('Step')} ${overview.step} · ${t(overview.level)}. ${t(mastery?'Review the whole level. Score at least 80% in each selected language to advance.':'10 questions · 80% to pass.')} ${pace?`${pace.passed_today}/${pace.daily_steps} ${t('steps passed today')}.`:''} ${t('Your work stays saved until you pass.')}`} error={error}>
    {(placement||remaining>0)&&<button className="button practice-start" disabled={busy} onClick={() => {sound('start');void run(() => studyRpc(placement ? 'begin_placement' : 'begin_practice'));}}>
      {t(busy ? 'Preparing…' : placement ? 'Start level check' : 'Start questions')} <ArrowRight size={19} aria-hidden="true"/>
    </button>}
    {!placement&&remaining===0&&<p><UiText text={"Daily goal complete. Your next step opens on your next study day."}/></p>}
  </PracticeStage>;
  if (!placement && 'finished' in active && active.finished) return <PracticeStage
    title={t(active.passed ? (active.mastery?'Level mastered!':'Step passed') : (active.mastery?'Try the mastery check again':'Try this step again'))}
    description={`${active.score}/${active.items.length} ${t('correct')} · ${t(active.passed ? remaining>0?'Great work! Continue to your next step today.':'Daily goal complete. Your next step opens on your next study day.' : active.mastery?'At least 80% in each assigned language is required. Try a fresh level review.':'You can retry today with a fresh mix.')}`} error={error}>
    {pace&&<p>{pace.passed_today}/{pace.daily_steps} <UiText text="steps passed today"/> · {remaining} <UiText text="remaining"/></p>}
    {remaining>0 && <button className="button practice-start" disabled={busy} onClick={() => {sound('start');void run(() => studyRpc('begin_practice'));}}>
      {active.passed?<><ArrowRight size={18} aria-hidden="true"/> {<UiText text={pace?.next_mastery?'Start mastery check':'Next step'}/>}</>:<><RotateCcw size={18} aria-hidden="true"/> <UiText text={"Retry"}/> {<UiText text={active.mastery?'mastery check':'step'}/>}</>}
    </button>}
  </PracticeStage>;
  if (index >= items.length) return <PracticeStage title={t(placement ? 'Level check complete' : 'All questions answered')}
    description={placement ? `${overview.placement?.score ?? 0}/10 ${t('correct')} · ${t('Starting at')} ${t(overview.placement?.result_level ?? overview.level)}` : t('Submit to see your score.')} error={error}>
    {!placement && <button className="button practice-start" disabled={busy} onClick={() => {sound('tap');void run(async()=>{const result=await studyRpc<PracticeOverview>('finish_practice',{attempt_id:overview.attempt?.id});sound(result.attempt?.passed?'pass':'retry');
        if (result.attempt?.passed) {
          setCelebration({ score: result.attempt.score ?? 0, total: result.attempt.items.length, mastery: Boolean(result.attempt.mastery) });
          await new Promise<void>(resolve => window.setTimeout(resolve, 1800));
        }});}}>
      {t(busy ? 'Submitting…' : 'Submit practice')} <Check size={19} aria-hidden="true"/>
    </button>}
  </PracticeStage>;

  function submit(value: PracticeResponse) {
    if (!current || feedback || busy || actionInFlight.current) return;
    sound('tap');
    void run(async()=>{
      const started=performance.now();
      let result:Feedback;
      try {
        result=await studyRpc<Feedback>(placement?'answer_placement':'answer_practice',placement
          ?{question_id:current.id,response:{value}}:{attempt_id:overview.attempt?.id,question_id:current.id,response:{value}});
        recordAnswerTiming('rpc',started);
      } catch(failure) {
        recordAnswerTiming('rpc-error',started);
        throw failure;
      }
      if(!placement&&overview.attempt&&onAnswer)onAnswer(overview.attempt.id,current.id,result);
      const id=sessionKey+':'+current.id;
      if(!sounded.current.has(id)){
        sounded.current.add(id);
        let consecutive=1;
        for(let i=index-1;i>=0&&answers[items[i].id]?.correct;i--)consecutive++;
        sound(result.correct?(consecutive%3===0?'combo':'correct'):'wrong');
      }
    },placement||!onAnswer,true);
  }

  return <PracticeQuestion key={current.id} item={current} index={index} total={items.length}
    answered={Object.keys(answers).length} context={placement ? 'Level check' : `${overview.attempt?.mastery?'Mastery check':'Practice'} · Step ${overview.attempt?.step ?? overview.step}`}
    feedback={feedback} busy={busy} error={error} check={submit} tap={()=>sound('tap')} next={() => {sound('next');setPosition(index + 1);}}/>;
}

function PracticeStage({ title, description, error, children, celebrating = false }: {
  title: string;
  description: string;
  error?: string;
  children?: ReactNode;
  celebrating?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [title]);

  return <section className={`practice-flow practice-state${celebrating ? ' practice-celebration' : ''}`} aria-labelledby="practice-state-title">
    <div className="practice-hero">
      {celebrating && <div className="practice-confetti" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <span key={i}/>)}</div>}
      <div className="practice-hero-copy">
        <h1 id="practice-state-title" ref={heading} tabIndex={-1}>{<UiText text={title}/>}</h1>
        <p>{<UiText text={description}/>}</p>
        {children}
      </div>
      <PencilSticker/>
    </div>
    {error && <p className="inline-error" role="alert">{error}</p>}
  </section>;
}
