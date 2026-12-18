import { UiText, useUiText, useUiLanguage } from './learnerLanguage';
import { useEffect, useRef, useState } from 'react';
import { practiceNote } from './practiceNotes';
import { recordAnswerTiming } from './practiceTiming';
import { ArrowRight, Check, CircleHelp, CornerDownLeft, LoaderCircle, Sparkles, Star } from 'lucide-react';
import type { Feedback, PracticeItem } from './Practice';

export type PracticeResponse = string | string[] | Record<string, string>;

const formatLabels: Record<string,string> = {mcq:'MCQ',fill:'Fill in the blank',find_mistake:'Find the mistake',correction:'Sentence correction',arrangement:'Sentence arrangement',vocabulary:'Vocabulary',matching:'Matching',transformation:'Sentence transformation',reading:'Reading comprehension',sentence_creation:'Create a sentence'};
const answerLabels: Record<PracticeItem['type'], string> = {
  mcq: 'Choose one answer',
  fill: 'Fill in the blank',
  matching: 'Match each pair',
  arrangement: 'Put the parts in order',
  translation: 'Type your translation',
  meaning: 'Type the meaning',
};

export function PencilSticker() {
  return <div className="practice-art" aria-hidden="true">
    <span className="practice-art-orbit"/>
    <Star className="practice-art-star" size={28} fill="currentColor"/>
    <Sparkles className="practice-art-spark" size={30}/>
    <span className="practice-pencil">
      <span className="practice-pencil-eraser"/>
      <span className="practice-pencil-face"><i/><i/><b/></span>
      <span className="practice-pencil-tip"/>
    </span>
    <span className="practice-art-dot"/>
  </div>;
}

export function PracticeQuestion({ item, index, total, answered, context, feedback, busy, error, check, next, tap, deferred=false }: {
  item: PracticeItem;
  index: number;
  total: number;
  answered: number;
  context: string;
  feedback?: Feedback;
  busy: boolean;
  error: string;
  check: (value: PracticeResponse) => void;
  next: () => void;
  tap?:()=>void;
  deferred?:boolean;
}) {
  const t=useUiText();
  const displayLanguage=useUiLanguage();
  const uiHindi=displayLanguage==='both'?item.language==='hi':displayLanguage==='hi';
  const [draft, setDraft] = useState('');
  const [slowCheck,setSlowCheck]=useState(false);
  const submittedAt=useRef<number|null>(null);
  const note=practiceNote(item);
  const [chosen, setChosen] = useState<number[]>([]);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const feedbackPanel = useRef<HTMLDivElement>(null);
  const tiles = item.tiles ?? [];
  const hasFeedback = Boolean(feedback);
  const isTextAnswer = item.type === 'fill' || item.type === 'translation' || item.type === 'meaning';
  const hindiChoices = isTextAnswer && (item.options?.length ?? 0) > 1;
  const optionLanguage = item.options?.every(option => /[\u0900-\u097f]/.test(option)) ? 'hi' : 'en';
  const multipleChoice = item.type === 'mcq' || hindiChoices;
  const typed = isTextAnswer && !hindiChoices;
  const answerLabel = hindiChoices
    ? (item.type === 'translation' ? 'Choose the translation'
      : item.type === 'meaning' ? 'Choose the meaning' : 'Choose the missing word')
    : answerLabels[item.type];
  const ready = item.type === 'matching' ? Object.keys(matches).length === item.left?.length
    : item.type === 'arrangement' ? chosen.length > 0 && chosen.length === tiles.length
    : Boolean(draft.trim());

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!busy || hasFeedback) {setSlowCheck(false);return;}
    const timer=window.setTimeout(()=>setSlowCheck(true),850);
    return ()=>window.clearTimeout(timer);
  }, [busy,hasFeedback]);
  useEffect(() => {
    if (!hasFeedback) return;
    // Measure when confirmed feedback reaches the rendering pipeline.
    if(submittedAt.current!==null){
      recordAnswerTiming('feedback',submittedAt.current);
      submittedAt.current=null;
    }
    feedbackPanel.current?.focus();
  }, [hasFeedback]);

  function updateMatch(left: string, value: string) {
    tap?.();
    setMatches(previous => {
      const nextMatches = { ...previous };
      if (value) nextMatches[left] = value;
      else delete nextMatches[left];
      return nextMatches;
    });
  }

  return <section className="practice-flow" aria-labelledby="practice-question">
    <header className="practice-tracker">
      <div className="practice-tracker-line">
        <span className="practice-context"><span className="practice-context-icon"><Sparkles size={17} aria-hidden="true"/></span>{<UiText text={context}/>}</span>
        <span className="practice-count"><UiText text={"Question"}/> <strong>{index + 1}</strong><span> / {total}</span></span>
      </div>
      <progress value={answered} max={total} aria-label={t("Questions answered")}/>
    </header>
    <div className="practice-question-body">
      <div className="practice-hero">
        <div className="practice-hero-copy">
          <span className="practice-language" lang={item.language}>{item.language === 'hi' ? 'हिन्दी' : t('English')} · {t(item.format&&formatLabels[item.format]?formatLabels[item.format]:item.format==='paired'?'Combined MCQ':item.type==='mcq'?'MCQ':item.type==='fill'?'Fill in the blank':item.type==='arrangement'?'Word order':item.type==='matching'?'Matching':item.type==='translation'?'Translation':'Meaning')}</span>
          <h1 id="practice-question" tabIndex={-1} ref={heading} lang={item.language}>{item.prompt}</h1>
        </div>
        <PencilSticker/>
      </div>

      {item.passage&&<article className="panel" lang={item.language}><p style={{whiteSpace:"pre-wrap"}}>{item.passage}</p></article>}
      {!item.format||!formatLabels[item.format]?<details className="practice-learning-note"><summary><CircleHelp size={20} aria-hidden="true"/> {uiHindi?'सीखने का नोट':'Learning note'} <span>{uiHindi?'कैसे हल करें':'How to solve'}</span></summary><div><p>{note.rule}</p>{note.example&&<small>{note.example}</small>}</div></details>:null}
      <form className="practice-answers" onSubmit={event => {
        event.preventDefault();
        if (feedback || !ready || busy) return;
        const value = item.type === 'matching' ? matches : item.type === 'arrangement' ? chosen.map(tile => tiles[tile]) : draft;
        submittedAt.current=performance.now();
        check(value);
      }}>
        <fieldset disabled={busy || hasFeedback}>
          <legend>{<UiText text={answerLabel}/>}</legend>
          {multipleChoice && <div className="practice-options">
            {item.options?.map((option, optionIndex) => <label className="practice-option" key={`${optionIndex}-${option}`}>
              <input type="radio" name={item.id} value={option} checked={draft === option} onChange={() => {tap?.();setDraft(option);}}/>
              <span className="practice-option-letter" aria-hidden="true">{String.fromCharCode(65 + optionIndex)}</span>
              <span lang={hindiChoices ? optionLanguage : item.language}>{option}</span>
              <Check className="practice-option-check" size={19} aria-hidden="true"/>
            </label>)}
          </div>}
          {typed && <label className="practice-type-answer">
            <span><UiText text={"Your answer"}/></span>
            <input value={draft} onChange={event => setDraft(event.target.value)} autoComplete="off" spellCheck={false}/>
          </label>}
          {item.type === 'matching' && <div className="practice-matches">
            {item.left?.map(left => <label className="practice-match" key={left}>
              <strong lang={item.language}>{left}</strong>
              <select value={matches[left] ?? ''} onChange={event => updateMatch(left, event.target.value)}>
                <option value=""><UiText text={"Choose a match"}/></option>{item.right?.map(right => <option key={right} lang={item.language} value={right}>{right}</option>)}
              </select>
            </label>)}
          </div>}
          {item.type === 'arrangement' && <div className="practice-arrangement">
            {chosen.length > 0
              ? <ol className="practice-arranged" aria-label={t("Your answer")} lang={item.language}>
                {chosen.map(tile => <li key={tile}>{tiles[tile]}</li>)}
              </ol>
              : <p className="practice-arranged"><UiText text={"Tap a tile to start your answer."}/></p>}
            <div className="practice-tiles" lang={item.language}>
              {tiles.map((tile, tileIndex) =>
                <button type="button" className="practice-tile" key={tileIndex}
                  disabled={chosen.includes(tileIndex)} onClick={() => {tap?.();setChosen([...chosen, tileIndex]);}}>{tile}</button>
              )}
            </div>
            <button type="button" className="text-button practice-undo" disabled={!chosen.length} onClick={() => setChosen(chosen.slice(0, -1))}>
              <CornerDownLeft size={16} aria-hidden="true"/> {t('Undo last tile')}
            </button>
          </div>}
        </fieldset>

        {feedback && <div className="practice-feedback" data-correct={feedback.correct} ref={feedbackPanel}
          tabIndex={-1} role="status">
          <span className="practice-feedback-icon" aria-hidden="true">{feedback.correct ? <Star size={22} fill="currentColor"/> : <CircleHelp size={23}/>}</span>
          <div>
            <strong>{<UiText text={feedback.correct ? 'Nice work!' : 'Let’s review'}/>}</strong>
            {feedback.solution!==undefined&&<p><b>{uiHindi?'सही उत्तर: ':'Correct answer: '}</b>{typeof feedback.solution==='string'?feedback.solution:Array.isArray(feedback.solution)?feedback.solution.join(' '):feedback.solution&&typeof feedback.solution==='object'?Object.entries(feedback.solution).map(([left,right])=>left+' → '+String(right)).join('; '):String(feedback.solution)}</p>}
            <p>{feedback.explanation}</p>
            {feedback.rule && <p><b>{uiHindi?'नियम: ':'Rule: '}</b>{feedback.rule}</p>}
            {feedback.note && <p><b>{uiHindi?'सीखने का नोट: ':'Learning note: '}</b>{feedback.note}</p>}
            {feedback.rule_usage && <p><b>{uiHindi?'कहाँ लागू करें: ':'Where to use it: '}</b>{feedback.rule_usage}</p>}
            {feedback.method&&<p><b>{uiHindi?'हल करने का तरीका: ':'How to solve: '}</b>{feedback.method}</p>}
            {feedback.examples?.length===2&&<div><b>{uiHindi?'दो उदाहरण: ':'Two more examples: '}</b><ol>{feedback.examples.map((example,i)=><li key={i}>{example}</li>)}</ol></div>}
            {feedback.common_mistake&&<p><b>{uiHindi?'सामान्य गलती: ':'Common mistake: '}</b>{feedback.common_mistake}</p>}
            {feedback.trick&&<p><b>{uiHindi?'आसान तरीका: ':'Easy trick: '}</b>{feedback.trick}</p>}
            {feedback.revision&&!feedback.trick && <small>{feedback.revision}</small>}
          </div>
        </div>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="practice-form-actions">
          {feedback ? <button className="button practice-action" type="button" onClick={next}>
            {t(index + 1 === total ? 'Finish questions' : 'Next question')} <ArrowRight size={19} aria-hidden="true"/>
          </button> : <button className="button practice-action" data-checking={busy||undefined} disabled={busy || !ready} aria-busy={busy}>
            {t(deferred?(busy?'Saving…':'Save answer'):(busy ? 'Checking…' : 'Check answer'))} {busy?<LoaderCircle className="practice-check-spinner" size={19} aria-hidden="true"/>:<Check size={19} aria-hidden="true"/>}
          </button>}
        </div>
        <span className={busy&&slowCheck&&!feedback?'practice-check-status':'practice-check-status sr-only'} role="status" aria-live="polite">
          {busy&&!feedback?t(deferred?'Saving your answer.':slowCheck?'Waiting for confirmation. Please keep this question open.':'Checking your answer.'):''}
        </span>
      </form>
    </div>
  </section>;
}
