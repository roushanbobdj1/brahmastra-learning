import { useEffect, useState } from 'react';
import { AudioLines, BookOpen, Brain, Check, Gamepad2, Keyboard, Sparkles, Star, Timer, Trophy, Volume2, VolumeX } from 'lucide-react';
import { supabase } from './api';
import { coursePath } from './journey';
import type { Word } from './journey';
import { levels, type LearningPlan, type Lesson } from './types';
import { message, SpeakButton } from './ui';
import { playSpeech, stopSpeech } from './speech';

const games = [
  { id:'match', name:'Word Match', icon:Brain, description:'Match a word with its meaning.' },
  { id:'sentence', name:'Sentence Builder', icon:BookOpen, description:'Put the words in sentence order.' },
  { id:'speed', name:'Speed Quiz', icon:Timer, description:'Find the right meaning before time runs out.' },
  { id:'memory', name:'Memory Challenge', icon:Gamepad2, description:'Flip cards to find pairs.' },
  { id:'spell', name:'Spelling Challenge', icon:Keyboard, description:'Listen and type the word you hear.' },
  { id:'grammar', name:'Grammar Detective', icon:AudioLines, description:'Spot the original course sentence.' },
] as const;

type Game = typeof games[number]['id'];
type Difficulty = 'steady' | 'challenge';
type GameResult = { game: Game; difficulty: Difficulty; score: number; created_at: string };
const normalize = (value: string) => value.trim().normalize('NFC').toLocaleLowerCase().replace(/\s+/g,' ');

function shuffle<T>(items: T[], seed: number) {
  const copy = [...items];
  for (let index=copy.length-1; index>0; index--) {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    const other = seed%(index+1);
    [copy[index],copy[other]] = [copy[other],copy[index]];
  }
  return copy;
}

export function Games({ plan, words, lessons }: { plan: LearningPlan; words: Word[]; lessons: Lesson[] }) {
  const [game, setGame] = useState<Game | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('steady');
  const [language, setLanguage] = useState<'en'|'hi'>(plan.language==='hi'?'hi':'en');
  const [sound, setSound] = useState(() => localStorage.getItem('brahmastra-arcade-sound')==='on');
  const [history, setHistory] = useState<GameResult[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [best, setBest] = useState<Partial<Record<Game,number>>>({});
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    supabase?.from('game_results').select('game,difficulty,score,created_at').order('created_at',{ascending:false}).limit(25)
      .then(({data,error}) => { if (active) { if (error) setHistoryError(error.message); else {setHistory(data as GameResult[]);setHistoryError('');} } });
    void Promise.all(games.map(async ({id}) => {
      const result = await supabase?.from('game_results').select('score').eq('game',id).order('score',{ascending:false}).limit(1).maybeSingle();
      return [id,result?.data?.score ?? 0];
    })).then(entries => { if (active) setBest(Object.fromEntries(entries)); });
    return () => { active = false; };
  }, [version]);
  const range = levels.slice(levels.indexOf(plan.start_level),levels.indexOf(plan.target_level)+1);
  const selected = words.filter(word => range.includes(word.level));
  const sentences = coursePath(lessons,plan,[]).ordered.filter(lesson => lesson.track===language)
    .flatMap(lesson => lesson.examples.map(([line]) => line.trim()).filter(line => line.split(/\s+/).length>=4 && line.length<=140));
  function toggleSound() { setSound(!sound); localStorage.setItem('brahmastra-arcade-sound',sound?'off':'on'); }
  async function save(score: number) {
    if (!supabase || !game) return;
    const { error } = await supabase.from('game_results').insert({ game,difficulty,score });
    if (error) throw new Error(error.message);
    setVersion(current => current+1);
  }
  const active = games.find(entry => entry.id===game);
  return <div className="journey-page games-page">
    <section className="games-hero"><div><span className="eyebrow"><Sparkles size={16} /> Learn through play</span><h1>Learning games</h1><p>Practise words and sentences from your course.</p></div>
      <div className="games-hero-art" aria-hidden="true"><Star className="games-hero-star" size={27} fill="currentColor" />
        <span className="games-controller"><Gamepad2 size={75} /><span className="games-controller-face" /></span><Sparkles className="games-hero-spark" size={28} /></div></section>
    <div className="edition-filters"><label>Difficulty<select value={difficulty} onChange={event => setDifficulty(event.target.value as Difficulty)}>
      <option value="steady">Steady</option><option value="challenge">Challenge</option></select></label>
      {plan.language==='both' && <label>Practice language<select value={language} onChange={event => setLanguage(event.target.value as 'en'|'hi')}><option value="en">English</option><option value="hi">हिन्दी</option></select></label>}
      <button className="button outline" aria-pressed={sound} onClick={toggleSound}>{sound?<Volume2 size={17}/>:<VolumeX size={17}/>} {sound?'Sound on':'Sound off'}</button></div>
    {active ? <><button className="text-button" onClick={() => setGame(null)}>All games</button>
      <section className="panel study-focus arcade-play illustrated-arcade-play"><h2>{active.name}</h2><p>{active.description}</p>
        <GameSession key={`${game}-${difficulty}-${language}`} game={active.id} difficulty={difficulty} language={language} sound={sound} words={selected} sentences={sentences} save={save}/>
      </section></>
      : <div className="game-grid">{games.map(({ id,name,icon:Icon,description }) => <button className="panel arcade-card illustrated-arcade-card" key={id} onClick={() => setGame(id)}>
        <span className="arcade-icon arcade-sticker"><Icon size={26}/></span><strong>{name}</strong><span>{description}</span>
        {Boolean(best[id]) && <small><Trophy size={15}/> Best · {best[id]} pts</small>}
      </button>)}</div>}
    <section className="panel study-focus illustrated-game-history"><h2>Recent games</h2>
      {historyError && <p className="inline-error" role="alert">{historyError}</p>}
      {!history.length && !historyError && <p>Finish a game to start your history.</p>}
      <div className="game-history">{history.map((item,index) => <div key={index}><span>{games.find(game => game.id===item.game)?.name} <small>{new Date(item.created_at).toLocaleDateString()} · {item.difficulty}</small></span>
        <strong>{item.score} pts</strong></div>)}</div>
    </section>
  </div>;
}

function GameSession({ game, difficulty, language, sound, words, sentences, save }: {
  game: Game; difficulty: Difficulty; language: 'en'|'hi'; sound: boolean; words: Word[]; sentences: string[]; save: (score: number) => Promise<void>;
}) {
  const [seed] = useState(() => Math.floor(Math.random()*100000));
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState('');
  const [tiles, setTiles] = useState<number[]>([]);
  const [verdict, setVerdict] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(difficulty==='challenge'?8:15);
  const [finished, setFinished] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [flips, setFlips] = useState<number[]>([]);
  const [matches, setMatches] = useState<string[]>([]);
  const [turns, setTurns] = useState(0);
  const matchWords = shuffle(words,seed).slice(0,difficulty==='challenge'?5:3);
  const cards = shuffle(matchWords.flatMap(word => [{ id:word.id,value: word.en },{id:word.id,value: word.hi}]),seed+7);
  const orderedWords = shuffle(words,seed);
  const orderedSentences = shuffle([...new Set(sentences)],seed);
  const total = Math.min(5,(game==='sentence'||game==='grammar')?orderedSentences.length:orderedWords.length);
  const word = orderedWords[round];
  const sentence = orderedSentences[round];
  const tokens = sentence?.split(/\s+/) ?? [];
  const visible = difficulty==='steady'?3:5;
  const options = word ? shuffle([word,...orderedWords.filter(other => other.id!==word.id).slice(0,visible-1)],seed+round) : [];
  const listenWord = language==='en'?word?.en:word?.hi;
  const target = game==='spell' ? listenWord : language==='en' ? word?.hi : word?.en;
  const reverse = language==='en'?word?.en:word?.hi;

  useEffect(() => {
    if (game!=='speed' || verdict!==null || finished) return;
    if (remaining===0) { setVerdict(`Time’s up. The answer was ${target}.`); return; }
    const timeout = setTimeout(() => setRemaining(remaining-1),1000);
    return () => clearTimeout(timeout);
  }, [game,verdict,finished,remaining,target]);
  useEffect(() => {
    if (flips.length!==2 || game!=='memory') return;
    const [first,second] = flips.map(index => cards[index]);
    const timer = setTimeout(() => {
      if (first.id===second.id) {
        setMatches(current => [...current,first.id]);
        if (matches.length+1===matchWords.length) {
          setScore(Math.max(50,matchWords.length*100-(turns-matchWords.length)*15));
          setFinished(true);
        }
      }
      setFlips([]);
    },650);
    return () => clearTimeout(timer);
  }, [flips,game]);
  useEffect(() => {
    if (!finished || persisted) return;
    void persist();
  }, [finished]);
  useEffect(() => () => stopSpeech(), [round,game]);
  useEffect(() => { if (!sound) stopSpeech(); },[sound]);
  function say(value: string) { playSpeech(value,language); }
  function grade(value: string, expected: string) {
    if (verdict!==null) return;
    const correct = normalize(value)===normalize(expected);
    if (correct) setScore(score+(difficulty==='challenge'?150:100));
    setVerdict(correct?'Correct!':`Correct answer: ${expected}`);
    if (sound) say(correct ? (language==='hi'?'सही':'Correct') : expected);
  }
  function advance() {
    if (round+1>=total) { setFinished(true); return; }
    setRound(round+1); setVerdict(null);setTiles([]);setAnswer('');setRemaining(difficulty==='challenge'?8:15);
  }
  async function persist() {
    setWorking(true);setError('');
    try { await save(score);setPersisted(true); } catch (failure) { setError(message(failure)); }
    finally { setWorking(false); }
  }
  if (finished) return <div className="game-finish"><Trophy size={34}/><h3>{score} points</h3>
    {score>=300 && <span className="study-state complete"><Check size={16}/> Arcade milestone</span>}
    {working && <p role="status">Saving score…</p>}{persisted && <p>Score saved to your game history.</p>}
    {error && <p role="alert">{error} <button className="text-button" onClick={() => void persist()}>Save again</button></p>}
  </div>;
  if (game==='memory') {
    if (cards.length<4) return <p>More vocabulary is needed at your current course levels.</p>;
    return <><p>{matches.length}/{matchWords.length} pairs · {turns} turns</p><div className="memory-grid">
      {cards.map((card,index) => {
        const shown = flips.includes(index)||matches.includes(card.id);
        return <button key={index} className={shown?'revealed':''} disabled={shown||flips.length>=2}
          aria-label={shown?card.value:`Flip card ${index+1}`}
          onClick={() => { if (flips.length===1) setTurns(turns+1);setFlips([...flips,index]); }}>{shown?card.value:'?'}</button>;
      })}
    </div></>;
  }
  if (!total || ((game==='match'||game==='speed') && options.length<2)) return <p>More course examples are needed for this game at your selected levels.</p>;
  const scrambled = shuffle(tokens.map((_,index) => index),seed+round);
  const wrongSentence = [...tokens.slice(1),tokens[0]].join(' ');
  return <>
    <div className="quiz-meta"><span>Round {round+1}/{total} · {score} points</span>{game==='speed' && <strong>{remaining}s</strong>}</div>
    {(game==='match'||game==='speed') && <><h3 lang={language}>{reverse}</h3><div className="game-options">{options.map(option => {
      const value = language==='en'?option.hi:option.en;
      return <button key={option.id} disabled={verdict!==null} onClick={() => grade(value,target!)}>{value}</button>;
    })}</div></>}
    {game==='sentence' && <><div className="sentence-output" aria-live="polite">{tiles.map(index => tokens[index]).join(' ') || 'Choose words to build the sentence'}</div>
      <div className="device-actions">{scrambled.map(index => <button className="button outline" key={index} disabled={tiles.includes(index)||verdict!==null}
        onClick={() => setTiles([...tiles,index])}>{tokens[index]}</button>)}</div>
      <div className="device-actions"><button className="button outline" disabled={!tiles.length||verdict!==null} onClick={() => setTiles(tiles.slice(0,-1))}>Undo</button>
        <button className="button primary" disabled={tiles.length!==tokens.length||verdict!==null} onClick={() => grade(tiles.map(index => tokens[index]).join(' '),sentence)}>Check sentence</button></div></>}
    {game==='grammar' && <div className="game-options">{shuffle([sentence,wrongSentence],seed+round).map((option,index) =>
      <button key={index} disabled={verdict!==null} onClick={() => grade(option,sentence)}>{option}</button>)}</div>}
    {game==='spell' && <form className="study-focus spell-form" onSubmit={event => {event.preventDefault();grade(answer,target!);}}>
      <SpeakButton text={listenWord ?? ''} lang={language} label="Hear the word"/>
      {language==='en' && <p lang="hi">Meaning · {word.hi}</p>}
      <label>Type the word<input value={answer} onChange={event => setAnswer(event.target.value)} disabled={verdict!==null} lang={language}/></label>
      <button className="button primary" disabled={!answer.trim()||verdict!==null}>Check spelling</button></form>}
    {verdict!==null && <><p className="game-feedback" role="status">{verdict}</p><button className="button primary" onClick={advance}>{round+1>=total?'Finish game':'Next round'}</button></>}
  </>;
}
