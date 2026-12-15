import { UiText, useUiLanguage } from './learnerLanguage';
import { playSound } from './appSound';
import { useEffect,useRef,useState } from 'react';
import {useLiveData} from './liveSync';
import { ChallengeBoard, ChallengeClock, type ChallengeTiming } from './ChallengeBoard';
import { ArrowLeft, ArrowRight, BookOpen, Check, CircleHelp, CloudSun, ExternalLink, Newspaper, RefreshCw, Sparkles, Star, Trophy, X } from 'lucide-react';
import { studyRpc } from './study';
import { message } from './ui';

type Question = { id:number; en:{question:string;options:string[]}; hi:{question:string;options:string[]};
  answer?:number; selected?:number; explanationEn?:string; explanationHi?:string;
  sourceUrl:string; sourceTitle:string; sourcePublishedOn:string };
type Edition = { day:string; status:'ready'|'preparing'; questions:Question[]; timing?:ChallengeTiming|null };
type AnswerDelta={day:string;question:Question;answered_count:number;timing?:ChallengeTiming|null};

function NewsBuddy({ mood='happy' }: { mood?: 'happy'|'thinking'|'wow' }) {
  return <svg className={`news-buddy news-buddy-${mood}`} viewBox="0 0 188 196" fill="none" role="img" aria-label="Smiling cartoon newspaper mascot">
    <ellipse cx="94" cy="186" rx="54" ry="8" fill="#38226C" opacity=".16"/>
    <path className="buddy-arm-left" d="M43 92C18 86 13 66 21 62" stroke="#38235F" strokeWidth="8" strokeLinecap="round"/>
    <path className="buddy-arm-right" d="M146 92C168 83 172 66 169 57" stroke="#38235F" strokeWidth="8" strokeLinecap="round"/>
    <circle cx="22" cy="59" r="8" fill="#FFC55B" stroke="#38235F" strokeWidth="4"/>
    <circle cx="169" cy="55" r="8" fill="#FFC55B" stroke="#38235F" strokeWidth="4"/>
    <path d="M72 152L66 174M119 152L124 174" stroke="#38235F" strokeWidth="9" strokeLinecap="round"/>
    <path d="M54 177H72M116 177H134" stroke="#38235F" strokeWidth="9" strokeLinecap="round"/>
    <path d="M42 33Q42 23 52 23H136Q147 23 147 34V144Q147 154 137 154H51Q42 154 42 144V33Z" fill="#FFF7DA" stroke="#38235F" strokeWidth="5"/>
    <path d="M42 42H147V63H42V42Z" fill="#FFD36F"/>
    <path d="M56 34H117" stroke="#38235F" strokeWidth="5" strokeLinecap="round"/>
    <path d="M57 52H129" stroke="#38235F" strokeWidth="5" strokeLinecap="round"/>
    <rect x="54" y="77" width="33" height="24" rx="5" fill="#8C6BE5"/>
    <path d="M98 80H133M98 92H126M54 113H135M54 125H122" stroke="#C4B5A0" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="72" cy="91" r="5" fill="#312453"/>
    <circle cx="116" cy="91" r="5" fill="#312453"/>
    {mood==='thinking' ? <path d="M88 105Q94 101 100 105" stroke="#312453" strokeWidth="4" strokeLinecap="round"/> : mood==='wow'
      ? <ellipse cx="94" cy="107" rx="6" ry="8" fill="#312453"/>
      : <path d="M87 104Q94 113 102 104" stroke="#312453" strokeWidth="4" strokeLinecap="round"/>}
    <circle cx="59" cy="103" r="6" fill="#FF9A91" opacity=".75"/><circle cx="129" cy="103" r="6" fill="#FF9A91" opacity=".75"/>
    <path d="M122 13L125 20L132 23L125 26L122 33L119 26L112 23L119 20Z" fill="#FFCD56" stroke="#38235F" strokeWidth="2"/>
  </svg>;
}

export function CurrentAffairs({ onSettings }: { onSettings: () => void }) {
  const [edition,setEdition]=useState<Edition|null>(null);
  const displayLanguage=useUiLanguage();
  const [language,setLanguage]=useState<'en'|'hi'>('hi');
  const uiHindi=displayLanguage==='both'?language==='hi':displayLanguage==='hi';
  const [busy,setBusy]=useState<number|null>(null);
  const [error,setError]=useState('');
  const [index,setIndex]=useState(0);
  const [opening,setOpening]=useState(false);
  const {content}=useLiveData();const lastContent=useRef(content);
  async function refresh() {
    setError(''); setOpening(true);
    try { const updated=await studyRpc<Edition>('get_current_affairs'); setEdition(updated); setIndex(Math.max(0,updated.questions.findIndex(q=>q.selected===undefined))); }
    catch (failure) { setError(message(failure)); }
    finally { setOpening(false); }
  }
  useEffect(()=>{if(lastContent.current===content)return;if(opening||busy!==null)return;lastContent.current=content;if(edition?.status==='preparing')void refresh();},[content,opening,busy,edition?.status]);
  async function answer(question:Question,selected:number) {
    if (!edition || question.selected!==undefined || busy!==null || opening) return;
    setBusy(question.id); setError('');
    try {
      const delta=await studyRpc<AnswerDelta>('answer_current_affair_delta',{edition_day:edition.day,question_id:question.id,selected_option:selected});
      let updated:Edition={...edition,timing:delta.timing,questions:edition.questions.map(q=>q.id===delta.question.id?delta.question:q)};
      // Keep the server-confirmed answer even if a second device changed other answers.
      setEdition(updated);
      if(updated.questions.filter(q=>q.selected!==undefined).length!==delta.answered_count){
        updated=await studyRpc<Edition>('get_current_affairs');setEdition(updated);
      }
      const graded = updated.questions.find(item => item.id === question.id);
      if (graded?.answer !== undefined && graded.selected !== undefined) {
        playSound(updated.questions.length === 10 && updated.questions.every(item => item.selected !== undefined) ? 'finish' : graded.selected === graded.answer ? 'correct' : 'wrong');
      }
    }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(null); }
  }
  const questions=edition?.questions||[];
  const current=questions[index];
  const answered=questions.filter(question=>question.selected!==undefined).length;
  const correct=questions.filter(question=>question.selected!==undefined && question.selected===question.answer).length;
  const complete=answered===10;
  const mood=current?.selected===undefined ? 'thinking' : current.selected===current.answer ? 'happy' : 'wow';
  const speech=complete ? (uiHindi?'वाह! आज की यात्रा पूरी!':'Hooray! Quest complete!')
    : current?.selected===undefined ? (uiHindi?'चलो, आज की खबरें जानें!':'Let’s explore today’s news!')
    : current.selected===current.answer ? (uiHindi?'कमाल! बिल्कुल सही ✨':'Brilliant! You got it ✨')
      : (uiHindi?'नई बात सीख ली! 🌟':'A new fact learned! 🌟');
  return <div className="current-affairs-page">
    <section className="current-hero">
      <div className="current-hero-copy"><span className="current-kicker"><Sparkles size={14}/> <UiText text={"DAILY NEWS QUEST"}/></span>
        <h1>{uiHindi?'खबरों की मज़ेदार दुनिया!':'The curious news club!'}</h1>
        <p>{uiHindi?'हर दिन 10 नई खबरें, 10 सवाल और ढेर सारी नई सीख।':'Ten fresh stories, ten playful questions, and something new to learn every day.'}</p>
        <div className="current-hero-badges"><span><CloudSun size={16}/> {edition?.day||'Today'}</span><span><Star size={16}/> 10 {uiHindi?'सवाल':'questions'}</span></div>
      </div>
      <div className="current-hero-art" aria-hidden="true"><span className="current-art-star current-art-star-one">✦</span><span className="current-art-star current-art-star-two">✳</span><span className="current-art-sticker"><UiText text={"WOW!"}/></span><NewsBuddy mood={mood}/></div>
      <div className="current-language" role="group" aria-label="Question language">
        <button className={language==='hi'?'selected':''} aria-pressed={language==='hi'} onClick={()=>setLanguage('hi')}>हिन्दी</button>
        <button className={language==='en'?'selected':''} aria-pressed={language==='en'} onClick={()=>setLanguage('en')}><UiText text={"English"}/></button>
      </div>
    </section>
    {error && <div className="current-notice" role="alert"><CircleHelp size={24}/>{error}<button className="button primary" onClick={()=>void refresh()}><RefreshCw size={16}/> <UiText text={"Retry"}/></button></div>}
    <ChallengeBoard kind="current_affairs" refreshKey={complete ? 1 : 0} onSettings={onSettings} hindi={uiHindi}/>
    {!edition && !error && <div className="challenge-start"><div><strong>{uiHindi?'आज की चुनौती के लिए तैयार?':'Ready for today’s news challenge?'}</strong><p>{uiHindi?'सवाल खोलते ही समय शुरू होगा। सभी 10 सवाल पूरे करें।':'Your timer starts when the questions open. Finish all ten to rank.'}</p></div><button className="button primary" disabled={opening} onClick={()=>void refresh()}>{opening?(uiHindi?'लोड हो रहा है…':'Opening…'):(uiHindi?'शुरू करें / जारी रखें':'Start / resume')}<ArrowRight size={17}/></button></div>}
    {edition?.status==='preparing' && <div className="current-notice"><BookOpen size={28}/><strong>{uiHindi?'आज के सवाल तैयार हो रहे हैं':'Today’s questions are being prepared'}</strong><p>{uiHindi?'थोड़ी देर में फिर देखें।':'Please check back shortly.'}</p><button className="button primary" onClick={()=>void refresh()}><RefreshCw size={16}/> <UiText text={"Refresh"}/></button></div>}
    {current && <>
      <ChallengeClock timing={edition?.timing} completed={complete} hindi={uiHindi}/>
      <section className="current-journey" aria-label="Quiz progress">
        <div className="current-journey-head"><div><span className="current-section-label">{uiHindi?'तुम्हारी यात्रा':'YOUR JOURNEY'}</span><strong>{answered}/10 {uiHindi?'पूरे':'done'}</strong></div><span className="current-score-chip"><Star size={16} fill="currentColor"/> {correct} {uiHindi?'सही':'correct'}</span></div>
        <div className="current-progress-track"><span style={{width:`${answered*10}%`}}/></div>
        <div className="current-pips">{questions.map((question,i)=><button key={question.id} aria-label={`${uiHindi?'सवाल':'Question'} ${i+1}${question.selected!==undefined?', answered':''}`}
          aria-current={i===index?'step':undefined} className={`${i===index?'active ':''}${question.selected!==undefined?'done':''}`} onClick={()=>setIndex(i)}>{question.selected!==undefined?<Check size={16} strokeWidth={3}/>:i+1}</button>)}</div>
      </section>
      <div className="current-stage">
        <aside className="current-buddy-note" aria-live="polite"><span className="current-buddy-bubble">{speech}</span><span className="current-note-sparkle">✦</span></aside>
        <article className="current-question" key={current.id}>
          <div className="current-question-top"><span className="current-question-sticker"><Newspaper size={18}/>{uiHindi?'खबर चुनौती':'NEWS CHALLENGE'}</span><span>{String(index+1).padStart(2,'0')} / 10</span></div>
          <h2>{current[language].question}</h2>
          <div className="current-options">{current[language].options.map((option,i)=><button key={i}
            disabled={opening || busy!==null || current.selected!==undefined} onClick={()=>void answer(current,i)}
            className={current.answer===i?'correct':current.selected===i?'incorrect':''}>
            <span className="current-option-letter">{String.fromCharCode(65+i)}</span><span className="current-option-text">{option}</span>
            {current.selected!==undefined && current.answer===i && <Check size={20} strokeWidth={3}/>}
            {current.selected===i && current.answer!==i && <X size={20} strokeWidth={3}/>}</button>)}</div>
          {busy===current.id && <div className="current-saving" role="status">{uiHindi?'जवाब सहेज रहे हैं…':'Saving your answer…'}</div>}
          {current.selected!==undefined && <div className={`current-explanation ${current.selected===current.answer?'right':'wrong'}`}>
            <div className="current-explanation-heading"><span>{current.selected===current.answer?<Star size={21} fill="currentColor"/>:<BookOpen size={21}/>}</span><strong>{current.selected===current.answer ? (uiHindi?'शानदार जवाब!':'Spot on!') : (uiHindi?'सीखने का मौका!':'A little discovery!')}</strong></div>
            {current.selected!==current.answer && <p className="current-correct-line">{uiHindi?'सही जवाब':'Correct answer'}: <strong>{current[language].options[current.answer!]}</strong></p>}
            <p>{language==='hi'?current.explanationHi:current.explanationEn}</p>
            <a href={current.sourceUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/>{uiHindi?'खबर का स्रोत देखें':'Read the source'} · {current.sourceTitle} ({current.sourcePublishedOn})</a>
          </div>}
        </article>
      </div>
      <div className="current-actions"><button className="current-previous" disabled={index===0} onClick={()=>setIndex(i=>i-1)}><ArrowLeft size={18}/>{uiHindi?'पिछला':'Previous'}</button>
        <button className="current-next" disabled={index===9} onClick={()=>setIndex(i=>i+1)}>{uiHindi?'अगला सवाल':'Next question'}<ArrowRight size={18}/></button></div>
      {complete && <div className="current-complete" role="status"><span className="current-complete-stars" aria-hidden="true">✦ ★ ✦</span><Trophy size={40}/><div><strong>{uiHindi?'आज की न्यूज़ यात्रा पूरी!':'News quest complete!'}</strong><p>{uiHindi?'कल फिर मिलेंगे 10 नई खबरों के साथ।':'Come back tomorrow for ten new stories.'}</p></div><span className="current-complete-score">{correct}/10</span></div>}
    </>}
  </div>;
}
