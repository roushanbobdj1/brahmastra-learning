import {useId} from 'react';
import {ArrowRight,Check,Clock3,Sparkles,Target} from 'lucide-react';
import {UiText,useUiText} from './learnerLanguage';
import type {PracticeOverview} from './Practice';
import type {LearningPlan} from './types';
import './today-goal.css';

export function GoalMascot({celebrate}:{celebrate:boolean}){
 const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const g=(name:string)=>'url(#'+uid+'-'+name+')';
 return <svg className="goal-mascot" viewBox="0 0 148 132" aria-hidden="true" focusable="false">
  <defs>
   <linearGradient id={uid+'-body'} x1="0" y1="0" x2=".9" y2="1"><stop stopColor="#fffdf6"/><stop offset="1" stopColor="#dce1ff"/></linearGradient>
   <linearGradient id={uid+'-fin'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#c7a7ff"/><stop offset="1" stopColor="#8053d1"/></linearGradient>
   <linearGradient id={uid+'-gold'} x1="0" y1="0" x2=".9" y2="1"><stop stopColor="#fff0a4"/><stop offset="1" stopColor="#f4b84f"/></linearGradient>
   <linearGradient id={uid+'-glass'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#dcfaff"/><stop offset="1" stopColor="#78c9f7"/></linearGradient>
  </defs>
  <circle cx="75" cy="66" r="54" fill="currentColor" opacity=".07"/><circle cx="75" cy="66" r="45" fill="white" opacity=".48"/>
  <path d="M18 78C-1 59 57 14 107 25c28 6 23 19 11 30" fill="none" stroke="currentColor" strokeOpacity=".20" strokeDasharray="4 6" strokeWidth="1.5" strokeLinecap="round"/>
  <ellipse cx="76" cy="117" rx="29" ry="5" fill="currentColor" opacity=".12"/>
  <g className="goal-stars">
   <path className="goal-spark" d="M25 17q1.5 8 9 9-7.5 1.5-9 9-1.5-7.5-9-9 7.5-1 9-9Z" fill="#f5b950"/>
   <path className="goal-spark goal-spark-two" d="M122 44q1.2 6 7 7-6 1.2-7 7-1-5.8-7-7 5.8-1 7-7Z" fill="#f5b950"/>
   <path className="goal-spark goal-spark-three" d="M29 88q1 5.5 7 7-6 1-7 7-1-6-7-7 6-1.5 7-7Z" fill="#a48ae9"/>
   <circle cx="115" cy="88" r="2.8" fill="#e28fb3"/><circle cx="46" cy="15" r="2" fill="#8acbdc"/>
   <path d="M104 14v8m-4-4h8" stroke="#d5ae63" strokeWidth="2" strokeLinecap="round"/>
  </g>
  {celebrate?<g className="goal-character goal-trophy">
    <path d="M51 37H33v13q0 17 22 23M99 37h18v13q0 17-22 23" fill="none" stroke="#c78b36" strokeWidth="8" strokeLinecap="round"/>
    <path d="M51 37H33v10q0 13 20 19M99 37h18v10q0 13-20 19" fill="none" stroke="#ffe4a2" strokeWidth="2.7" strokeLinecap="round"/>
    <path d="M48 28h54v31q0 26-27 33-27-7-27-33Z" fill={g('gold')} stroke="#c78b36" strokeWidth="2.2" strokeLinejoin="round"/>
    <path d="M55 33h40" stroke="#fff9d7" strokeWidth="4" strokeLinecap="round"/>
    <path d="M75 92v13M59 108h32" stroke="#c78b36" strokeWidth="8" strokeLinecap="round"/>
    <path d="M60 106h30" stroke="#ffe5a4" strokeWidth="3" strokeLinecap="round"/>
    <path d="m75 40 3.8 8 8.6 1.1-6.2 6 1.6 8.6-7.8-4.1-7.8 4.1 1.6-8.6-6.2-6 8.6-1.1Z" fill="#fff9dc"/>
    <g className="goal-eyes" fill="#74461f"><ellipse cx="64" cy="68" rx="2.6" ry="3.6"/><ellipse cx="86" cy="68" rx="2.6" ry="3.6"/></g>
    <path d="M70 74q5 7 10 0" fill="none" stroke="#74461f" strokeWidth="2.4" strokeLinecap="round"/>
    <ellipse cx="57" cy="75" rx="4" ry="2.2" fill="#eb9a8d"/><ellipse cx="93" cy="75" rx="4" ry="2.2" fill="#eb9a8d"/>
  </g>:<g className="goal-character goal-rocket">
    <g className="goal-thrust"><path d="M67 95q-10 17 8 31 18-14 8-31Z" fill="#f4b64c"/><path d="M72 96q-6 12 3 22 9-10 3-22Z" fill="#fff2ae"/></g>
    <path d="M55 66 38 82 37 104 59 91M95 66l17 16 1 22-22-13" fill={g('fin')} stroke="#7755bb" strokeWidth="2.2" strokeLinejoin="round"/>
    <path d="M62 88h26l-4 10H66Z" fill="#735bc0" stroke="#6046a6" strokeWidth="1.8"/>
    <path d="M75 13C49 37 47 56 56 85q19 15 38 0c9-29 7-48-19-72Z" fill={g('body')} stroke="#7660b5" strokeWidth="2.3" strokeLinejoin="round"/>
    <path d="M75 13q-13 12-19 26 19 6 38 0-6-14-19-26Z" fill={g('fin')} stroke="#7755bb" strokeWidth="1.6"/>
    <path d="M61 42q-5 10-3 18" stroke="#fff" strokeWidth="3.2" fill="none" strokeLinecap="round"/>
    <circle cx="75" cy="60" r="15" fill="#7354ba" stroke="#6843aa" strokeWidth="1.5"/>
    <circle cx="75" cy="60" r="11.8" fill={g('glass')} stroke="#e5faff" strokeWidth="2"/>
    <path d="M69 57q2-6 8-6" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
    <g className="goal-eyes" fill="#40527c"><ellipse cx="70" cy="61" rx="2" ry="2.7"/><ellipse cx="80" cy="61" rx="2" ry="2.7"/></g>
    <path d="M72 65q3 4 6 0" fill="none" stroke="#40527c" strokeWidth="1.8" strokeLinecap="round"/>
    <ellipse cx="66" cy="65" rx="2.6" ry="1.4" fill="#f1a3bc"/><ellipse cx="84" cy="65" rx="2.6" ry="1.4" fill="#f1a3bc"/>
    <path d="M65 82q10 4 20 0" stroke="#a58bd9" strokeWidth="2.2" strokeLinecap="round" fill="none"/>
  </g>}
 </svg>;
}

export function TodayGoalCard({overview,plan,stepsPassed,assignedSteps,onPractice}:{overview:PracticeOverview;plan:LearningPlan;stepsPassed:number;assignedSteps:number;onPractice:()=>void}){
 const tr=useUiText();
 const {step,today,last_advanced,attempt,pace}=overview;
 const complete=step>150;
 const finished=pace?pace.remaining_steps===0:last_advanced!==null&&last_advanced>=today;
 const total=complete?Math.max(1,assignedSteps):Math.max(1,pace?.daily_steps??1);
 const done=complete?Math.min(total,stepsPassed):Math.max(0,Math.min(total,pace?.passed_today??(finished?1:0)));
 const remaining=complete?0:Math.max(0,pace?.remaining_steps??(finished?0:1));
 const active=!!attempt&&!attempt.finished;
 const questions=active?attempt.items.length:10;
 const answered=active?Object.keys(attempt.answers).length:0;
 const mastery=active?!!attempt.mastery:!!pace?.next_mastery;
 const headline=complete?'You did it!':finished?'Goal complete!':mastery?'Mastery check':'Ready to practise?';
 const label=complete?'Open Master Hub':finished?'Review today’s practice':active?'Resume practice':attempt?.finished?(attempt.passed?'Continue practice':'Retry practice'):'Start practice';
 const status=complete?'Your next chapter awaits.':finished?'See you on your next study day.':null;
 return <section className="goal-card" data-goal-state={complete?'master':finished?'done':'active'} aria-labelledby="learning-goal">
  <div className="goal-head"><span className="goal-label"><Target size={15} aria-hidden="true"/><UiText text={complete?'Practice path':'Today’s goal'}/></span><span className="goal-chip">{complete?<><Sparkles size={14}/><UiText text="Master"/></>:<><Clock3 size={14}/>{pace?.minutes??plan.minutes} <UiText text="min plan"/></>}</span></div>
  <div className="goal-main">
   <div className="goal-copy"><h2 id="learning-goal"><UiText text={headline}/></h2>
    <div className="goal-subtitle">{status?<UiText text={status}/>:active?<><strong>{answered}/{questions}</strong> <UiText text="questions answered"/></>:<><strong>{questions}</strong> <UiText text="questions · 80% to pass"/></>}</div>
   </div>
   <GoalMascot celebrate={complete||finished}/>
  </div>
  <div className="goal-progress">
    <div className="goal-progress-label"><strong>{done}/{total} <UiText text={complete?'steps earned':'steps passed today'}/></strong><span>{complete||finished?<><Check size={15} aria-hidden="true"/><UiText text="Complete"/></>:<><UiText text={remaining+' left today'}/></>}</span></div>
    <progress aria-label={tr(complete?'Assigned steps passed':'Daily practice steps passed')} value={done} max={total}/>
  </div>
  <button type="button" className="button goal-action" onClick={onPractice}><UiText text={label}/><ArrowRight size={18} aria-hidden="true"/></button>
 </section>;
}
