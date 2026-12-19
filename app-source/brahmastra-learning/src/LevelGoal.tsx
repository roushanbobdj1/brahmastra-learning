import { ArrowRight, Check, Star } from 'lucide-react';
import { useUiText } from './learnerLanguage';
import type { LevelDashboardData } from './levelPath';
import './level-goal.css';

function SpaceFox({ done }: { done: boolean }) {
  return <svg className="orbit-fox" viewBox="0 0 180 156" aria-hidden="true" focusable="false">
    <circle cx="94" cy="80" r="66" fill="#b2dfff" opacity=".14"/>
    <ellipse cx="93" cy="85" rx="89" ry="28" transform="rotate(-24 93 85)" fill="none" stroke="#ccedff" opacity=".55" strokeDasharray="4 5"/>
    <g className="orbit-sparks" fill="#ffdf71">
      <path d="M27 19l4 11 11 4-11 4-4 11-4-11-11-4 11-4zM152 87l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>
      <circle cx="146" cy="24" r="4"/><circle cx="18" cy="91" r="3"/>
    </g>
    <g className="orbit-pilot" stroke="#282054" strokeWidth="3.5" strokeLinejoin="round">
      <path fill="#ff9937" d="M71 136Q15 148 23 98Q32 115 53 112Q76 110 71 136Z"/>
      <path fill="#fff6df" d="M23 98Q32 114 45 112L36 122L42 127L30 130Q20 118 23 98Z"/>
      <rect x="58" y="96" width="70" height="47" rx="21" fill="#e5edff"/>
      <path d="M123 119Q151 119 154 85" fill="none" strokeWidth="17" strokeLinecap="round"/>
      <path d="M123 119Q151 119 154 85" fill="none" stroke="#ecf6ff" strokeWidth="10" strokeLinecap="round"/>
      <path fill="#fff" d="M65 129Q42 137 48 116Q52 107 67 113Q79 120 65 129Z"/>
      <circle cx="93" cy="66" r="54" fill="#a9edff"/>
      <circle cx="93" cy="66" r="48" fill="#47348f" stroke="#fff" strokeWidth="5"/>
      <path fill="#ff923b" d="M54 74L55 30Q57 22 80 45Q93 41 106 45Q130 22 131 30L132 74Q129 104 93 104Q57 104 54 74Z"/>
      <path d="M57 74Q70 63 93 82Q116 63 129 74Q126 101 93 102Q60 101 57 74Z" fill="#fff5de" stroke="none"/>
      <g strokeLinecap="round" fill="none">
        <path d={done?'M68 68q5-10 10 0M108 68q5-10 10 0':'M74 63v5M112 63v5'} strokeWidth="5"/>
        <path d="M85 85q8 10 16 0M90 78h6"/>
        <path d="M51 58Q53 36 76 25" stroke="white" opacity=".75" strokeWidth="5"/>
      </g>
      <path d="M65 78h7M114 78h7" stroke="#ff9785" strokeWidth="5" strokeLinecap="round"/>
      <path fill="#ffdc5d" d="M94 116l4 7 8 1-6 6 2 8-8-4-8 4 2-8-6-6 8-1Z"/>
      <g className="orbit-star"><path fill="#ffdc5d" d="M154 45l7 13 15 2-11 11 3 15-14-7-14 7 3-15-11-11 15-2Z"/>
        {done&&<path d="M147 66l5 5 9-11" fill="none" strokeLinecap="round"/>}
      </g>
    </g>
  </svg>;
}

export function LevelGoal({ data, hindi, onPractice }: {
  data: LevelDashboardData; hindi: boolean; onPractice: () => void;
}) {
  const t = useUiText();
  const o = data.overview;
  const active = o.attempt && !o.attempt.finished ? o.attempt : null;
  const retry = o.attempt?.finished && !o.attempt.passed;
  const done = data.passedToday > 0;
  const total = active?.items.length || o.attemptSize || (o.level <= 200 ? 10 : o.level <= 400 ? 15 : 20);
  const answered = active ? active.items.filter(q => active.answers[q.id]).length : 0;
  const progressLabel = done && !active && !retry
    ? (hindi ? 'अगले स्तर के सवाल' : 'Next level questions')
    : (hindi ? 'दिए गए जवाब' : 'Questions answered');
  const title = done ? (hindi ? 'आज का लक्ष्य पूरा!' : 'Goal complete!')
    : (hindi ? 'एक स्तर पास करें' : 'Pass one level');
  return <section className="goal-card orbit" data-goal-state={done ? 'done' : 'active'} aria-labelledby="learning-goal">
    <div className="orbit-copy">
      <span className="orbit-tag">{done ? <Check size={16}/> : <Star size={15} fill="currentColor"/>}{hindi ? 'आज का लक्ष्य' : 'Today’s goal'}</span>
      <h2 id="learning-goal">{title}</h2>
      <div className="orbit-level">{t('Level')} {o.level}</div>
      <div className="orbit-detail">{hindi ? total+' सवाल · 80% पर पास' : total+' questions · 80% to pass'}</div>
    </div>
    <SpaceFox done={done}/>
    <div className="orbit-track">
      <div><span>{progressLabel}</span><b>{answered}/{total}</b></div>
      <div className="orbit-steps" role="progressbar" aria-label={progressLabel}
        aria-valuemin={0} aria-valuenow={answered} aria-valuemax={total}>
        {Array.from({length:total},(_,i)=><i key={i} data-filled={i<answered}/>)}
      </div>
    </div>
    <button className="orbit-action" onClick={onPractice}>
      {t(active ? 'Resume practice' : retry ? 'Retry practice' : 'Start practice')}
      <ArrowRight size={19}/>
    </button>
  </section>;
}
