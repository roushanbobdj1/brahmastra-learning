import { UiText } from './learnerLanguage';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Brain, Check, Gamepad2, ListChecks, RotateCcw, Sparkles, Star, Timer, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { supabase } from './api';
import type { Word } from './journey';
import { levels, type LearningPlan } from './types';
import { message } from './ui';
import { eligibleGameWords, grammarChoices, normalizeGameText, shuffleGameItems, wordChoices, type GameId, type GameLanguage } from './gameLogic';
import { playGameSound } from './gameSound';
import { toggleSound } from './appSound';
import { useSoundVolume } from './useSoundVolume';

const games = [
  { id:'match', name:'Word Match', icon:Brain, description:'Pick the right meaning.', prompt:'Every word has a story.', tone:'violet' },
  { id:'sentence', name:'Sentence Builder', icon:BookOpen, description:'Build a sentence, one word at a time.', prompt:'Put the pieces together.', tone:'peach' },
  { id:'speed', name:'Speed Quiz', icon:Timer, description:'Beat the clock: is the meaning right?', prompt:'Think fast. Trust yourself.', tone:'mint' },
  { id:'memory', name:'Memory Flip', icon:Gamepad2, description:'Find the hidden word pairs.', prompt:'Remember what you reveal.', tone:'sky' },
  { id:'grammar', name:'Grammar Detective', icon:ListChecks, description:'Find the sentence written correctly.', prompt:'Spot the tiny mistake.', tone:'rose' },
] as const;
type Difficulty = 'steady' | 'challenge';
type GameResult = { game: GameId; difficulty: Difficulty; score: number; created_at: string };
type Verdict = { correct: boolean; detail: string };
const roundLength = 5;

export function Games({ plan, words }: { plan: LearningPlan; words: Word[] }) {
  const [game, setGame] = useState<GameId | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('steady');
  const [language, setLanguage] = useState<GameLanguage>(plan.language === 'hi' ? 'hi' : 'en');
  const sound = useSoundVolume() > 0;
  const [review, setReview] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);
  const [history, setHistory] = useState<GameResult[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [best, setBest] = useState<Partial<Record<GameId, number>>>({});
  const [historyVersion, setHistoryVersion] = useState(0);
  useEffect(() => {
    let active = true;
    supabase?.from('game_results').select('game,difficulty,score,created_at').order('created_at', { ascending:false }).limit(8)
      .then(({ data, error }) => { if (active) { if (error) setHistoryError(error.message); else { setHistory(data as GameResult[]); setHistoryError(''); } } });
    void Promise.all(games.map(async ({ id }) => {
      const result = await supabase?.from('game_results').select('score').eq('game', id).order('score', { ascending:false }).limit(1).maybeSingle();
      return [id, result?.data?.score ?? 0] as const;
    })).then(entries => { if (active) setBest(Object.fromEntries(entries)); });
    return () => { active = false; };
  }, [historyVersion]);
  const available = useMemo(() => {
    const current = Math.max(0, levels.indexOf(plan.start_level));
    const range = levels.slice(0, Math.min(levels.length, current + 2));
    return words.filter(word => range.includes(word.level));
  }, [words, plan.start_level]);
  const selected = useMemo(() => game ? eligibleGameWords(game, available) : available, [game, available]);
  const active = games.find(entry => entry.id === game);
  function start(next: GameId) {
    playGameSound('tap');
    setGame(next); setReview(false); setSessionVersion(value => value + 1);
  }
  async function save(gameId: GameId, mode: Difficulty, score: number) {
    if (!supabase) throw new Error('Sign in to save your score.');
    const { error } = await supabase.from('game_results').insert({ game:gameId, difficulty:mode, score });
    if (error) throw new Error(error.message);
    setHistoryVersion(value => value + 1);
  }
  return <div className="journey-page games-page arcade-page">
    <section className="games-hero"><div><span className="eyebrow"><Sparkles size={16}/> <UiText text={"The learning arcade"}/></span>
      <h1><UiText text={"Play your way to progress"}/></h1><p><UiText text={"Five quick games. Fresh questions first. One more round?"}/></p></div>
      <div className="games-hero-art" aria-hidden="true"><Star className="games-hero-star" size={27} fill="currentColor"/>
        <span className="games-controller"><Gamepad2 size={75}/><span className="games-controller-face"/></span><Sparkles className="games-hero-spark" size={28}/></div></section>
    <div className="arcade-toolbar">
      <div className="edition-filters"><label><UiText text={"Difficulty"}/><select value={difficulty} onChange={event => { setDifficulty(event.target.value as Difficulty); setSessionVersion(value => value + 1); }}>
        <option value="steady"><UiText text={"Steady · take your time"}/></option><option value="challenge"><UiText text={"Challenge · extra points"}/></option></select></label>
        {plan.language === 'both' && <label><UiText text={"Word language"}/><select value={language} onChange={event => { setLanguage(event.target.value as GameLanguage); setSessionVersion(value => value + 1); }}>
          <option value="en"><UiText text={"English → हिन्दी"}/></option><option value="hi"><UiText text={"हिन्दी → English"}/></option></select></label>}</div>
      <button className="arcade-sound-toggle" type="button" data-sound="off" aria-label="Toggle app sound effects" aria-pressed={sound} onClick={toggleSound}>{sound ? <Volume2 size={19}/> : <VolumeX size={19}/>} <UiText text="App sound"/> <UiText text={sound ? 'on' : 'off'}/></button>
    </div>
    {active ? <><button className="text-button arcade-back" onClick={() => setGame(null)}><ArrowLeft size={17}/> <UiText text={"All games"}/></button>
      <section className="panel study-focus arcade-play illustrated-arcade-play arcade-stage" data-tone={active.tone}>
        <div className="arcade-stage-heading"><span className="arcade-stage-icon"><active.icon size={27}/></span><div><span className="arcade-kicker">{<UiText text={review ? 'Revision round' : 'Fresh round'}/>}</span>
          <h2>{<UiText text={active.name}/>}</h2><p>{<UiText text={active.prompt}/>}</p></div><button className="icon-button arcade-close" aria-label="Close game" onClick={() => setGame(null)}><X size={21}/></button></div>
        <GameSession key={`${game}-${difficulty}-${language}-${review}-${sessionVersion}`} game={active.id} difficulty={difficulty}
          language={language} currentLevel={plan.start_level} words={selected} review={review} save={save}
          again={() => setSessionVersion(value => value + 1)} revision={() => { setReview(true); setSessionVersion(value => value + 1); }}/>
      </section></>
      : <><div className="arcade-section-heading"><div><span className="arcade-kicker"><UiText text={"Choose your challenge"}/></span><h2><UiText text={"Pick a game"}/></h2></div><span><UiText text={"About 2 minutes each"}/></span></div>
        <div className="game-grid">{games.map(({ id, name, icon:Icon, description, tone }, index) =>
          <button className="panel arcade-card illustrated-arcade-card" data-tone={tone} key={id} onClick={() => start(id)}>
            <span className="arcade-card-number">0{index + 1} / 05</span><span className="arcade-icon arcade-sticker"><Icon size={27}/></span>
            <strong>{<UiText text={name}/>}</strong><span>{<UiText text={description}/>}</span><span className="arcade-card-foot">
              <small>{best[id] ? <><Trophy size={14}/> <UiText text={"Best"}/> {best[id]} pts</> : 'Ready for your first round'}</small><ArrowRight size={19}/></span>
          </button>)}</div></>}
    <section className="panel study-focus illustrated-game-history arcade-history"><div className="arcade-section-heading"><div><span className="arcade-kicker"><UiText text={"Your journey"}/></span><h2><UiText text={"Recent games"}/></h2></div></div>
      {historyError && <p className="inline-error" role="alert">{historyError}</p>}
      {!history.length && !historyError && <p><UiText text={"Finish a game to start your history."}/></p>}
      <div className="game-history">{history.map((item, index) => <div key={index}><span>{<UiText text={games.find(entry => entry.id === item.game)?.name ?? 'Past game'}/>}
        <small>{new Date(item.created_at).toLocaleDateString()} · {item.difficulty}</small></span><strong>{item.score} <UiText text="pts"/></strong></div>)}</div>
    </section>
  </div>;
}

function GameSession({ game, difficulty, language, currentLevel, words, review, save, again, revision }: {
  game: GameId; difficulty: Difficulty; language: GameLanguage; currentLevel: LearningPlan['start_level']; words: Word[]; review: boolean;
  save: (game: GameId, difficulty: Difficulty, score: number) => Promise<void>; again: () => void; revision: () => void;
}) {
  const [seed] = useState(() => Math.floor(Math.random() * 0x7fffffff));
  const [pool] = useState(words);
  const [questions, setQuestions] = useState<Word[]>([]);
  const [status, setStatus] = useState<'loading' | 'playing' | 'empty' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [tiles, setTiles] = useState<number[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [remaining, setRemaining] = useState(difficulty === 'challenge' ? 8 : 15);
  const [finished, setFinished] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [working, setWorking] = useState(false);
  const [flips, setFlips] = useState<number[]>([]);
  const [matches, setMatches] = useState<string[]>([]);
  const [turns, setTurns] = useState(0);
  const historyLanguage: GameLanguage = game === 'sentence' || game === 'grammar' ? 'en' : language;
  useEffect(() => {
    let active = true;
    async function load() {
      if (!pool.length) { setStatus('empty'); return; }
      const candidates = [
        ...shuffleGameItems(pool.filter(word => word.level === currentLevel), seed),
        ...shuffleGameItems(pool.filter(word => levels.indexOf(word.level) < levels.indexOf(currentLevel)), seed + 1),
        ...shuffleGameItems(pool.filter(word => levels.indexOf(word.level) > levels.indexOf(currentLevel)), seed + 2),
      ];
      if (review) { setQuestions(candidates.slice(0, game === 'memory' ? difficulty === 'challenge' ? 5 : 3 : roundLength)); setStatus('playing'); return; }
      if (!supabase) { setLoadError('Sign in to play fresh games.'); setStatus('error'); return; }
      const { data, error } = await supabase.rpc('claim_game_questions', {
        p_game:game, p_language:historyLanguage, p_word_ids:candidates.map(word => word.id),
        p_limit:game === 'memory' ? difficulty === 'challenge' ? 5 : 3 : roundLength,
      });
      if (!active) return;
      if (error) { setLoadError(error.message); setStatus('error'); return; }
      const byId = new Map(candidates.map(word => [word.id, word]));
      const chosen = (data as string[]).map(id => byId.get(id)).filter((word): word is Word => Boolean(word));
      setQuestions(chosen); setStatus(chosen.length ? 'playing' : 'empty');
    }
    void load();
    return () => { active = false; };
  }, [game, difficulty, historyLanguage, review, seed, pool, currentLevel]);
  const cards = useMemo(() => shuffleGameItems(questions.flatMap(word => [
    { id:word.id, value:word.en }, { id:word.id, value:word.hi },
  ]), seed + 7), [questions, seed]);
  const word = questions[round];
  const tokens = word?.example.trim().split(/\s+/) ?? [];
  const target = word ? language === 'en' ? word.hi : word.en : '';
  const prompt = word ? language === 'en' ? word.en : word.hi : '';
  const choices = word ? wordChoices(word, pool, language, seed + round, difficulty === 'challenge' ? 4 : 3) : [];
  const speedDecoy = choices.find(option => option.id !== word?.id);
  const speedShowsCorrect = (seed + round) % 2 === 0 || !speedDecoy;
  const speedMeaning = speedShowsCorrect ? target : language === 'en' ? speedDecoy!.hi : speedDecoy!.en;
  const grammar = word ? grammarChoices(word.example.trim(), seed + round) : null;
  const scrambled = shuffleGameItems(tokens.map((_, index) => index), seed + round);
  useEffect(() => {
    if (game !== 'speed' || status !== 'playing' || verdict || finished) return;
    if (remaining === 0) { setVerdict({ correct:false, detail:`Time's up. ${prompt} means ${target}.` }); playGameSound('wrong'); return; }
    const timer = setTimeout(() => setRemaining(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [game, status, verdict, finished, remaining, prompt, target]);
  useEffect(() => {
    if (flips.length !== 2 || game !== 'memory') return;
    const [first, second] = flips.map(index => cards[index]);
    const timer = setTimeout(() => {
      if (first.id === second.id) {
        playGameSound('correct');
        setMatches(current => [...current, first.id]);
        if (matches.length + 1 === questions.length) {
          setScore(Math.max(50, questions.length * 100 - (turns - questions.length) * 15));
          setFinished(true); playGameSound('finish');
        }
      } else playGameSound('wrong');
      setFlips([]);
    }, 600);
    return () => clearTimeout(timer);
  }, [flips, game, cards, matches, questions.length, turns]);
  useEffect(() => { if (finished) void persist(); }, [finished]);
  function grade(value: string, expected: string, detail: string) {
    if (verdict) return;
    const correct = normalizeGameText(value) === normalizeGameText(expected);
    if (correct) setScore(current => current + (difficulty === 'challenge' ? 150 : 100));
    setVerdict({ correct, detail:correct ? detail : `Correct answer: ${expected}. ${detail}` });
    playGameSound(correct ? 'correct' : 'wrong');
  }
  function advance() {
    playGameSound('tap');
    if (round + 1 >= questions.length) { setFinished(true); playGameSound('finish'); return; }
    setRound(value => value + 1); setVerdict(null); setTiles([]); setRemaining(difficulty === 'challenge' ? 8 : 15);
  }
  async function persist() {
    setWorking(true); setSaveError('');
    try { await save(game, difficulty, score); setPersisted(true); }
    catch (failure) { setSaveError(message(failure)); }
    finally { setWorking(false); }
  }
  if (status === 'loading') return <div className="arcade-message" role="status"><span className="arcade-spinner"/><UiText text={"Finding fresh questions…"}/></div>;
  if (status === 'error') return <div className="arcade-message"><p role="alert">{loadError}</p><button className="button outline" onClick={again}><RotateCcw size={17}/> <UiText text={"Try again"}/></button></div>;
  if (status === 'empty') return <div className="arcade-message"><Trophy size={38}/><h3>{<UiText text={words.length ? 'You have played every fresh question here!' : 'More words are coming soon'}/>}</h3>
    <p>{<UiText text={words.length ? 'New questions will appear as the word bank grows. You can also revisit past questions.' : 'Try another game or level for now.'}/>}</p>
    {words.length > 0 && !review && <button className="button primary" onClick={revision}><RotateCcw size={17}/> <UiText text={"Play revision round"}/></button>}</div>;
  if (finished) return <div className="game-finish arcade-finish"><div className="arcade-confetti" aria-hidden="true">✦ ✦ ✦</div><Trophy size={43}/>
    <span className="arcade-kicker"><UiText text={"Round complete"}/></span><h3>{score} <UiText text="points"/></h3><p>{<UiText text={review ? 'Great revision! Your memory is getting stronger.' : 'Fresh questions played. Keep the streak going!'}/>}</p>
    {score >= 300 && <span className="study-state complete"><Check size={16}/> <UiText text={"Arcade milestone"}/></span>}
    {working && <p role="status"><UiText text={"Saving score…"}/></p>}{persisted && <p><UiText text={"Score saved to your game history."}/></p>}
    {saveError && <p role="alert">{saveError} <button className="text-button" onClick={() => void persist()}><UiText text={"Save again"}/></button></p>}
    <button className="button primary" onClick={again}><UiText text={"Play another round"}/> <ArrowRight size={17}/></button></div>;
  if (game === 'memory') return <div className="arcade-session"><div className="arcade-meta"><strong>{matches.length}/{questions.length} pairs found</strong><span>{turns} turns</span></div>
    <div className="arcade-progress"><span style={{ width:`${questions.length ? matches.length / questions.length * 100 : 0}%` }}/></div>
    <p className="arcade-instruction"><UiText text={"Flip two cards. Match each English word with its Hindi meaning."}/></p>
    <div className="memory-grid arcade-memory-grid">{cards.map((card, index) => {
      const shown = flips.includes(index) || matches.includes(card.id);
      return <button key={`${card.id}-${index}`} className={shown ? 'revealed' : ''} disabled={shown || flips.length >= 2}
        aria-label={shown ? card.value : `Flip card ${index + 1}`}
        onClick={() => { playGameSound('tap'); if (flips.length === 1) setTurns(value => value + 1); setFlips(current => [...current, index]); }}>
        {shown ? card.value : <span aria-hidden="true">✦</span>}</button>;
    })}</div></div>;
  if (!word) return <div className="arcade-message"><UiText text={"No questions are available for this round."}/></div>;
  return <div className="arcade-session" key={round}><div className="arcade-meta"><strong><UiText text={"Round"}/> {round + 1} / {questions.length}</strong><span>{score} points</span></div>
    <div className="arcade-progress"><span style={{ width:`${(round + (verdict ? 1 : 0)) / questions.length * 100}%` }}/></div>
    {game === 'speed' && <div className="arcade-timer" role="timer"><Timer size={18}/> {remaining}s left</div>}
    {game === 'match' && <><span className="arcade-kicker"><UiText text={"Find the meaning"}/></span>
      <h3 className="arcade-prompt" lang={language === 'en' ? 'en' : 'hi'}>{prompt}</h3>
      <div className="game-options arcade-options">{choices.map(option => {
        const value = language === 'en' ? option.hi : option.en;
        const isAnswer = normalizeGameText(value) === normalizeGameText(target);
        return <button key={option.id} className={verdict ? isAnswer ? 'correct' : 'muted' : ''} disabled={Boolean(verdict)}
          onClick={() => grade(value, target, `${prompt} means ${target}.`)}>{value}</button>;
      })}</div></>}
    {game === 'speed' && <><span className="arcade-kicker"><UiText text={"Is this meaning right?"}/></span>
      <h3 className="arcade-prompt" lang={language === 'en' ? 'en' : 'hi'}>{prompt}</h3>
      <div className="arcade-speed-claim">{speedMeaning}</div>
      <div className="game-options arcade-options arcade-speed-options">
        <button disabled={Boolean(verdict)} className={verdict && speedShowsCorrect ? 'correct' : ''}
          onClick={() => grade('yes', speedShowsCorrect ? 'yes' : 'no', `${prompt} means ${target}.`)}><UiText text={"Yes, that's right"}/> <Check size={18}/></button>
        <button disabled={Boolean(verdict)} className={verdict && !speedShowsCorrect ? 'correct' : ''}
          onClick={() => grade('no', speedShowsCorrect ? 'yes' : 'no', `${prompt} means ${target}.`)}><UiText text={"No, different meaning"}/> <X size={18}/></button>
      </div></>}
    {game === 'sentence' && <><span className="arcade-kicker"><UiText text={"English sentence puzzle"}/></span><h3 className="arcade-question"><UiText text={"Tap the words in the right order"}/></h3>
      <div className="sentence-output arcade-sentence-output" aria-live="polite">{tiles.map(index => tokens[index]).join(' ') || 'Your sentence appears here…'}</div>
      <div className="arcade-word-tiles">{scrambled.map(index => <button className="button outline" key={index} disabled={tiles.includes(index) || Boolean(verdict)}
        onClick={() => { playGameSound('tap'); setTiles(current => [...current, index]); }}>{tokens[index]}</button>)}</div>
      <div className="device-actions"><button className="button outline" disabled={!tiles.length || Boolean(verdict)} onClick={() => setTiles(current => current.slice(0, -1))}><UiText text={"Undo"}/></button>
        <button className="button primary" disabled={tiles.length !== tokens.length || Boolean(verdict)}
          onClick={() => grade(tiles.map(index => tokens[index]).join(' '), word.example.trim(), 'Read the whole sentence to check its word order.')}><UiText text={"Check sentence"}/></button></div></>}
    {game === 'grammar' && <><span className="arcade-kicker"><UiText text={"Grammar detective"}/></span><h3 className="arcade-question"><UiText text={"Which sentence is written correctly?"}/></h3>
      <div className="game-options arcade-options arcade-grammar-options">{grammar?.options.map((option, index) =>
        <button key={index} className={verdict ? normalizeGameText(option) === normalizeGameText(word.example) ? 'correct' : 'muted' : ''}
          disabled={Boolean(verdict)} onClick={() => grade(option, word.example.trim(), grammar.explanation)}>{option}</button>)}</div></>}
    {verdict && <div className={`arcade-feedback ${verdict.correct ? 'correct' : 'wrong'}`} role="status"><strong>{<UiText text={verdict.correct ? 'Nice work!' : 'Keep going!'}/>}</strong>
      <p>{verdict.detail}</p><button className="button primary" onClick={advance}>{<UiText text={round + 1 >= questions.length ? 'Finish game' : 'Next round'}/>} <ArrowRight size={17}/></button></div>}
  </div>;
}
