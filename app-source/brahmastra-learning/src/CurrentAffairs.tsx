import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, RefreshCw, Newspaper } from 'lucide-react';
import { studyRpc } from './study';
import { message } from './ui';

type Question = { id:number; en:{question:string;options:string[]}; hi:{question:string;options:string[]};
  answer?:number; selected?:number; explanationEn?:string; explanationHi?:string;
  sourceUrl:string; sourceTitle:string; sourcePublishedOn:string };
type Edition = { day:string; status:'ready'|'preparing'; questions:Question[] };

export function CurrentAffairs() {
  const [edition,setEdition]=useState<Edition|null>(null);
  const [language,setLanguage]=useState<'en'|'hi'>('hi');
  const [busy,setBusy]=useState<number|null>(null);
  const [error,setError]=useState('');
  const [index,setIndex]=useState(0);
  async function refresh() {
    setError('');
    try { setEdition(await studyRpc<Edition>('get_current_affairs')); }
    catch (failure) { setError(message(failure)); }
  }
  useEffect(()=>{ void refresh(); },[]);
  async function answer(question:Question,selected:number) {
    if (question.selected!==undefined || busy!==null) return;
    setBusy(question.id); setError('');
    try { setEdition(await studyRpc<Edition>('answer_current_affair',{question_id:question.id,selected_option:selected})); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(null); }
  }
  const questions=edition?.questions||[];
  const current=questions[index];
  const answered=questions.filter(question=>question.selected!==undefined).length;
  const correct=questions.filter(question=>question.selected!==undefined && question.selected===question.answer).length;
  return <div className="current-affairs-page">
    <section className="current-hero"><div className="current-icon"><Newspaper size={29}/></div><div>
      <span className="current-eyebrow">DAILY CURRENT AFFAIRS · {edition?.day||'TODAY'}</span>
      <h1>{language==='hi'?'आज के करेंट अफेयर्स':'Today’s Current Affairs'}</h1>
      <p>{language==='hi'?'परीक्षा और रोज़मर्रा की समझ के लिए 10 नए सवाल। हर जवाब के साथ कारण और स्रोत।':'10 fresh questions for exams and everyday understanding. Each answer includes an explanation and source.'}</p>
    </div><div className="current-language" aria-label="Question language">
      <button className={language==='hi'?'selected':''} onClick={()=>setLanguage('hi')}>हिन्दी</button>
      <button className={language==='en'?'selected':''} onClick={()=>setLanguage('en')}>English</button>
    </div></section>
    {error && <div className="current-notice" role="alert">{error} <button onClick={()=>void refresh()}>Retry</button></div>}
    {!edition && !error && <div className="current-notice">Loading today’s questions…</div>}
    {edition?.status==='preparing' && <div className="current-notice"><BookOpen size={24}/><strong>{language==='hi'?'आज के सवाल तैयार हो रहे हैं':'Today’s questions are being prepared'}</strong><p>{language==='hi'?'कृपया थोड़ी देर में फिर देखें।':'Please check back shortly.'}</p><button className="button primary" onClick={()=>void refresh()}><RefreshCw size={16}/> Refresh</button></div>}
    {current && <>
      <div className="current-progress"><span>{answered}/10 {language==='hi'?'पूरे':'answered'}</span><span>{correct} {language==='hi'?'सही':'correct'}</span></div>
      <div className="current-progress-bar"><span style={{width:`${answered*10}%`}}/></div>
      <div className="current-pips" aria-label="Questions">{questions.map((question,i)=><button key={question.id} aria-label={`Question ${i+1}`} aria-current={i===index?'step':undefined}
        className={`${i===index?'active ':''}${question.selected!==undefined?'done':''}`} onClick={()=>setIndex(i)}>{i+1}</button>)}</div>
      <article className="current-question" key={current.id}>
        <span className="current-eyebrow">QUESTION {index+1} OF 10</span>
        <h2>{current[language].question}</h2>
        <div className="current-options">{current[language].options.map((option,i)=><button key={i}
          disabled={busy!==null || current.selected!==undefined} onClick={()=>void answer(current,i)}
          className={current.answer===i?'correct':current.selected===i?'incorrect':''}><span>{String.fromCharCode(65+i)}</span>{option}</button>)}</div>
        {current.selected!==undefined && <div className={`current-explanation ${current.selected===current.answer?'right':'wrong'}`}>
          <strong><CheckCircle2 size={18}/>{current.selected===current.answer ? (language==='hi'?'सही जवाब!':'Correct!') : (language==='hi'?'सही जवाब':'Correct answer') + ': ' + current[language].options[current.answer!]}</strong>
          <p>{language==='hi'?current.explanationHi:current.explanationEn}</p>
          <a href={current.sourceUrl} target="_blank" rel="noopener noreferrer">{language==='hi'?'स्रोत पढ़ें':'Read source'} · {current.sourceTitle} ({current.sourcePublishedOn}) ↗</a>
        </div>}
      </article>
      <div className="current-actions"><button className="button outline" disabled={index===0} onClick={()=>setIndex(i=>i-1)}>← {language==='hi'?'पिछला':'Previous'}</button>
        <button className="button primary" disabled={index===9} onClick={()=>setIndex(i=>i+1)}>{language==='hi'?'अगला':'Next'} →</button></div>
      {answered===10 && <div className="current-complete"><strong>{language==='hi'?'आज का अभ्यास पूरा!':'Today’s set complete!'}</strong><span>{correct}/10</span></div>}
    </>}
  </div>;
}
