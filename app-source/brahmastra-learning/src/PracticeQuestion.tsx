import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CircleHelp, CornerDownLeft, Sparkles, Star } from 'lucide-react';
import type { Feedback, PracticeItem } from './Practice';
import { SpeakButton } from './ui';

export type PracticeResponse = string | string[] | Record<string, string>;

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

export function PracticeQuestion({ item, index, total, answered, context, feedback, busy, error, check, next }: {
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
}) {
  const [draft, setDraft] = useState('');
  const [chosen, setChosen] = useState<number[]>([]);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const feedbackPanel = useRef<HTMLDivElement>(null);
  const tiles = item.tiles ?? [];
  const hasFeedback = Boolean(feedback);
  const isTextAnswer = item.type === 'fill' || item.type === 'translation' || item.type === 'meaning';
  const hindiChoices = isTextAnswer && (item.options?.length ?? 0) > 1;
  const multipleChoice = item.type === 'mcq' || hindiChoices;
  const typed = isTextAnswer && !hindiChoices;
  const answerLabel = hindiChoices
    ? (item.type === 'translation' ? 'Choose the Hindi translation'
      : item.type === 'meaning' ? 'Choose the Hindi meaning' : 'Choose the missing word')
    : answerLabels[item.type];
  const ready = item.type === 'matching' ? Object.keys(matches).length === item.left?.length
    : item.type === 'arrangement' ? chosen.length > 0 && chosen.length === tiles.length
    : Boolean(draft.trim());

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (hasFeedback) feedbackPanel.current?.focus();
  }, [hasFeedback]);

  function updateMatch(left: string, value: string) {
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
        <span className="practice-context"><span className="practice-context-icon"><Sparkles size={17} aria-hidden="true"/></span>{context}</span>
        <span className="practice-count">Question <strong>{index + 1}</strong><span> / {total}</span></span>
      </div>
      <progress value={answered} max={total} aria-label="Questions answered"/>
    </header>
    <div className="practice-question-body">
      <div className="practice-hero">
        <div className="practice-hero-copy">
          <span className="practice-language" lang={item.language}>{item.language === 'hi' ? 'हिन्दी' : 'English'}</span>
          <h1 id="practice-question" tabIndex={-1} ref={heading} lang={item.language}>{item.prompt}</h1>
          <SpeakButton text={item.prompt} lang={item.language} label="Listen to question"/>
        </div>
        <PencilSticker/>
      </div>

      <form className="practice-answers" onSubmit={event => {
        event.preventDefault();
        if (feedback || !ready || busy) return;
        const value = item.type === 'matching' ? matches : item.type === 'arrangement' ? chosen.map(tile => tiles[tile]) : draft;
        check(value);
      }}>
        <fieldset disabled={busy || hasFeedback}>
          <legend>{answerLabel}</legend>
          {multipleChoice && <div className="practice-options">
            {item.options?.map((option, optionIndex) => <div className="practice-option-row" key={`${optionIndex}-${option}`}><label className="practice-option">
              <input type="radio" name={item.id} value={option} checked={draft === option} onChange={() => setDraft(option)}/>
              <span className="practice-option-letter" aria-hidden="true">{String.fromCharCode(65 + optionIndex)}</span>
              <span lang={hindiChoices ? 'hi' : item.language}>{option}</span>
              <Check className="practice-option-check" size={19} aria-hidden="true"/>
            </label><SpeakButton text={option} lang={hindiChoices ? 'hi' : item.language}
              label={`Hear option ${String.fromCharCode(65 + optionIndex)}`}/></div>)}
          </div>}
          {typed && <label className="practice-type-answer">
            <span>Your answer</span>
            <input value={draft} onChange={event => setDraft(event.target.value)} autoComplete="off" spellCheck={false}/>
          </label>}
          {item.type === 'matching' && <div className="practice-matches">
            {item.left?.map(left => <label className="practice-match" key={left}>
              <strong lang={item.language}>{left}</strong>
              <select value={matches[left] ?? ''} onChange={event => updateMatch(left, event.target.value)}>
                <option value="">Choose a match</option>{item.right?.map(right => <option key={right} lang={item.language} value={right}>{right}</option>)}
              </select>
            </label>)}
          </div>}
          {item.type === 'arrangement' && <div className="practice-arrangement">
            {chosen.length > 0
              ? <ol className="practice-arranged" aria-label="Your answer" lang={item.language}>
                {chosen.map(tile => <li key={tile}>{tiles[tile]}</li>)}
              </ol>
              : <p className="practice-arranged">Tap a tile to start your answer.</p>}
            <div className="practice-tiles" lang={item.language}>
              {tiles.map((tile, tileIndex) =>
                <button type="button" className="practice-tile" key={tileIndex}
                  disabled={chosen.includes(tileIndex)} onClick={() => setChosen([...chosen, tileIndex])}>{tile}</button>
              )}
            </div>
            <button type="button" className="text-button practice-undo" disabled={!chosen.length} onClick={() => setChosen(chosen.slice(0, -1))}>
              <CornerDownLeft size={16} aria-hidden="true"/> Undo last tile
            </button>
          </div>}
        </fieldset>

        {feedback && <div className="practice-feedback" data-correct={feedback.correct} ref={feedbackPanel}
          tabIndex={-1} role="status">
          <span className="practice-feedback-icon" aria-hidden="true">{feedback.correct ? <Star size={22} fill="currentColor"/> : <CircleHelp size={23}/>}</span>
          <div>
            <strong>{feedback.correct ? 'Nice work!' : 'Let’s review'}</strong>
            <p>{feedback.explanation}</p>
            <SpeakButton text={feedback.explanation} lang={item.language} label="Listen to explanation"/>
            {feedback.revision && <small>{feedback.revision}</small>}
          </div>
        </div>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="practice-form-actions">
          {feedback ? <button className="button practice-action" type="button" onClick={next}>
            {index + 1 === total ? 'Finish questions' : 'Next question'} <ArrowRight size={19} aria-hidden="true"/>
          </button> : <button className="button practice-action" disabled={busy || !ready}>
            {busy ? 'Checking…' : 'Check answer'} <Check size={19} aria-hidden="true"/>
          </button>}
        </div>
      </form>
    </div>
  </section>;
}
