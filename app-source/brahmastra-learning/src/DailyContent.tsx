import { UiText } from './learnerLanguage';
import { playSound } from './appSound';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, Brain, Check, ChevronDown, Compass, Globe2, Lightbulb, Search, Sparkles, Star, Trophy } from 'lucide-react';
import type { Article, WordReview } from './types';
import type { Word } from './journey';
import { reviewWord } from './journey';
import { dayIn } from './api';
import { SkipOptionalActivity } from './SkipOptionalActivity';
import { studyRpc } from './study';
import { CurrentAffairsSource, message } from './ui';

type DailyWord = Word & { learned: boolean; example_hi?: string };
type WordResult = { score: number; answers: Record<string, { correct: boolean; answer: string }> };
type Topic = Article & { completed: boolean; practice?: { prompt: string; options: string[]; answer: number; explanation: string } };
type Edition = { day: string; dates: { day: string; words: boolean; knowledge: boolean }[]; words: DailyWord[];
  word_result: WordResult | null; knowledge: Topic[] };

function useEdition() {
  const [selected, setSelected] = useState('');
  const [edition, setEdition] = useState<Edition | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setEdition(null); setError('');
    studyRpc<Edition>('study_daily_content', selected ? { selected_day: selected } : {})
      .then(data => { if (active) setEdition(data); }).catch(failure => { if (active) setError(message(failure)); });
    return () => { active = false; };
  }, [selected, version]);
  return { edition, selected, setSelected, error, reload: () => setVersion(value => value + 1) };
}

function EditionPicker({ edition, selected, change, kind }: { edition: Edition; selected: string; change: (date: string) => void; kind: 'words' | 'knowledge' }) {
  return <label className="edition-select"><UiText text={"Edition"}/><select value={selected} onChange={event => change(event.target.value)}>
    <option value=""><UiText text={"Today"}/></option>{edition.dates.filter(item => item[kind] && (item.day !== edition.day || selected)).map(item => <option key={item.day}>{item.day}</option>)}
  </select></label>;
}

export function DailyWords({ userId, timezone, reviews, vocabulary, refresh }: {
  userId: string; timezone: string; reviews: WordReview[]; vocabulary: Word[]; refresh: () => Promise<void>;
}) {
  const { edition, selected, setSelected, error, reload } = useEdition();
  const [view, setView] = useState<'words' | 'alphabet' | 'revision' | 'test'>('words');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const today = dayIn(timezone);
  const due = reviews.filter(review => review.next_on <= today && vocabulary.some(word => word.id === review.word_id));
  const score = (id: string) => reviews.find(review => review.word_id === id)?.strength;
  const matches = (word: Word) => [word.en,word.hi,word.example].some(text => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const visibleWords = edition?.words.filter(word => matches(word) && (filter === 'all' || (filter === 'new' && !word.learned)
    || (filter === 'learned' && word.learned) || (filter === 'weak' && score(word.id) === 0)
    || (filter === 'mastered' && (score(word.id) ?? 0) >= 4))) ?? [];
  const learned = edition?.words.filter(word => word.learned).length ?? 0;
  async function run(action: () => Promise<unknown>, updateEdition = true) {
    setBusy(true); setIssue('');
    try { await action(); await refresh(); if (updateEdition) reload(); }
    catch (failure) { setIssue(message(failure)); }
    finally { setBusy(false); }
  }
  return <div className="journey-page"><div className="intro"><h1><UiText text={"Daily Words"}/></h1><p><UiText text={"Ten English words with Hindi meanings from the A–Z word bank and AI vocabulary."}/></p></div>
    <div className="segments" role="group" aria-label="Vocabulary practice">
      <button aria-pressed={view==='words'} onClick={() => setView('words')}><UiText text={"Word editions"}/></button>
      <button aria-pressed={view==='alphabet'} onClick={() => setView('alphabet')}><UiText text={"A–Z word bank"}/></button>
      <button aria-pressed={view==='revision'} onClick={() => setView('revision')}><UiText text={"Spaced revision"}/></button>
      <button aria-pressed={view==='test'} disabled={learned!==10} onClick={() => setView('test')}><UiText text={"Vocabulary test"}/></button>
    </div>
    {edition && (view==='words' || view==='test') && <div className="edition-filters"><EditionPicker edition={edition} selected={selected} kind="words" change={date => {setSelected(date);setView('words');}}/>
      <div><strong>{learned}/{edition.words.length || 10} words learned</strong><div className="progress-bar" role="progressbar" aria-label="Words learned" aria-valuemin={0} aria-valuemax={10} aria-valuenow={learned}><i style={{width:learned*10+'%'}}/></div></div></div>}
    {(error || issue) && <div className="notice error" role="alert">{error || issue}<button className="text-button" onClick={reload}><UiText text={"Retry"}/></button></div>}
    {!edition && !error && (view==='words' || view==='test') && <p role="status"><UiText text={"Loading the edition…"}/></p>}
    {view==='words' && edition && learned<edition.words.length &&
      <SkipOptionalActivity key={edition.day} activity="daily_words" edition={edition.day}/>}
    {view==='words' && edition && <>
      {edition.words.length>0 ? <><div className="edition-filters">
        <label><UiText text={"Search words"}/><Search size={15}/><input type="search" value={query} onChange={event => setQuery(event.target.value)}/></label>
        <label><UiText text={"Filter"}/><select value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="all"><UiText text={"All words"}/></option><option value="new"><UiText text={"To learn"}/></option><option value="learned"><UiText text={"Learned"}/></option>
          <option value="weak"><UiText text={"Weak"}/></option><option value="mastered"><UiText text={"Mastered"}/></option></select></label></div>
        <div className="daily-cards">{visibleWords.map(word => <article className="panel vocabulary-card" key={word.id}>
          <div className="panel-title"><h2>{word.en}</h2></div>
          <div className="device-actions"><p className="vocabulary-meaning" lang="hi">{word.hi}</p></div>
          {word.example && <blockquote>{word.example}{word.example_hi && <span lang="hi">{word.example_hi}</span>}</blockquote>}
          <button className={word.learned ? 'button outline' : 'button primary'} disabled={busy || word.learned}
            onClick={() => void run(() => studyRpc('study_mark_word', { word_key: word.id }))}>{word.learned ? <><Check size={17}/> <UiText text={"Learned"}/></> : 'Mark as learned'}</button>
        </article>)}</div>{!visibleWords.length && <p><UiText text={"No words match your search and filter."}/></p>}</> : <div className="panel study-focus"><h2><UiText text={"Words are being prepared"}/></h2><p><UiText text={"Select an earlier edition to revise while today’s words are prepared."}/></p></div>}
      {learned<10 && <p><UiText text={"Learn all ten words to unlock the vocabulary test."}/></p>}
      {edition.word_result && <p><UiText text={"Last test for"}/> {edition.day} · {edition.word_result.score}/10</p>}
    </>}
    {view==='alphabet' && <AlphabetWords/>}
    {view==='test' && edition && learned===10 && <VocabularyTest key={edition.day} edition={edition} done={refresh}/>}
    {view==='revision' && <><div className="journey-metrics">
      <div><BookOpen/><strong>{reviews.length}</strong><span><UiText text={"Words studied"}/></span></div>
      <div><Brain/><strong>{reviews.filter(word => word.strength>0).length}</strong><span><UiText text={"Retained words"}/></span></div>
      <div><Check/><strong>{reviews.filter(word => word.strength>=4).length}</strong><span><UiText text={"Mastered words"}/></span></div>
      <div><Lightbulb/><strong>{reviews.filter(word => word.strength===0).length}</strong><span><UiText text={"Weak words"}/></span></div></div>
      <h2><UiText text={"Due for review"}/></h2>{due.length===0 && <p><UiText text={"You’re caught up. Learn words from an edition to start a review schedule."}/></p>}
      <div className="daily-cards">{due.map(item => {
        const word = vocabulary.find(candidate => candidate.id===item.word_id)!;
        return <article className="panel vocabulary-card" key={word.id}><h2>{word.en}</h2><p>{word.example}</p><details><summary><UiText text={"Reveal meaning"}/> <ChevronDown size={16}/></summary><p lang="hi">{word.hi}</p>
          <div className="device-actions"><button className="button outline" disabled={busy} onClick={() => void run(() => reviewWord(userId,word,false,item,timezone), false)}><UiText text={"Review tomorrow"}/></button>
            <button className="button primary" disabled={busy} onClick={() => void run(() => reviewWord(userId,word,true,item,timezone), false)}><UiText text={"I remembered"}/></button></div>
        </details></article>;
      })}</div></>}
  </div>;
}

function AlphabetWords() {
  const [letter, setLetter] = useState('a');
  const [rows, setRows] = useState<Pick<Word, 'en' | 'hi'>[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setRows(null); setError('');
    studyRpc<Pick<Word, 'en' | 'hi'>[]>('study_alphabet_words', { initial: letter }).then(
      words => { if (active) setRows(words); },
      failure => { if (active) setError(message(failure)); }
    );
    return () => { active = false; };
  }, [letter]);

  return <section className="journey-page">
    <label className="edition-select"><UiText text={"First letter"}/><select value={letter} onChange={event => setLetter(event.target.value)}>
      {Array.from('abcdefghijklmnopqrstuvwxyz', value => <option key={value} value={value}>{value.toUpperCase()}</option>)}
    </select></label>
    {error ? <p role="alert">{error}</p> : !rows ? <p role="status"><UiText text={"Loading words…"}/></p> :
      <div className="daily-cards">{rows.map(word => <article className="panel vocabulary-card" key={word.en}>
        <div className="panel-title"><h2>{word.en}</h2></div>
        <div className="device-actions"><p className="vocabulary-meaning" lang="hi">{word.hi}</p></div>
      </article>)}</div>}
  </section>;
}

function VocabularyTest({ edition, done }: { edition: Edition; done: () => Promise<void> }) {
  const [answers, setAnswers] = useState<Record<string,string>>({});
  const [result, setResult] = useState<WordResult | null>(edition.word_result);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setWorking(true);
    try { setResult(await studyRpc<WordResult>('study_grade_words', { selected_day: edition.day, picks: answers })); playSound('finish'); await done(); }
    catch (failure) { setError(message(failure)); }
    finally { setWorking(false); }
  }
  return <form className="panel study-focus" onSubmit={submit}><h2><UiText text={"Vocabulary test"}/></h2>
    {result ? <><p><UiText text={"Score ·"}/> {result.score}/10</p>
      <ul>{edition.words.map(word => <li key={word.id}>{word.en} · {result.answers[word.id]?.correct ? 'Correct' : `Revise: ${result.answers[word.id]?.answer}`}</li>)}</ul>
      <button type="button" className="button outline" onClick={() => { setResult(null); setAnswers({}); }}><UiText text={"Try again"}/></button></>
      : <>{edition.words.map((word,index) => {
        const type = index%5;
        const value = answers[word.id] ?? '';
        const change = (value: string) => setAnswers({ ...answers, [word.id]: value });
        const choices = [word,...[1,2,3].map(offset => edition.words[(index+offset)%10])]
          .sort((a,b) => a.en.localeCompare(b.en)).map(candidate => (type===0 || type===2) ? candidate.hi : candidate.en);
        const prompt = `${index+1}. ${type===0 ? `Hindi meaning of “${word.en}”` : type===1 ? `English for “${word.hi}”` : type===2 ? `Match “${word.en}”` : type===3 && word.example
            ? `Fill the blank: ${word.example.replace(word.en,'____') === word.example ? '____ ('+word.hi+')' : word.example.replace(word.en,'____')}`
            : `Choose the English word for “${word.hi}”`}`;
        return <div className="edition-select" key={word.id}>
          <strong id={`word-question-${word.id}`}>{prompt}</strong>
          {type===0 || type===2 || type===4 ? <select aria-labelledby={`word-question-${word.id}`} required value={value} onChange={event => change(event.target.value)}><option value=""><UiText text={"Choose an answer"}/></option>{[...new Set(choices)].map(choice => <option key={choice}>{choice}</option>)}</select>
            : <input aria-labelledby={`word-question-${word.id}`} required maxLength={160} value={value} onChange={event => change(event.target.value)}/>}
        </div>;
      })}<button className="button primary" disabled={working}>{working ? 'Checking…' : 'Check answers'}</button></>}
    {error && <p className="inline-error" role="alert">{error}</p>}
  </form>;
}

export function DailyKnowledge() {
  const { edition, selected, setSelected, error, reload } = useEdition();
  const [category, setCategory] = useState('');
  const [answers, setAnswers] = useState<Record<string,number>>({});
  const [completed, setCompleted] = useState<string[]>([]);
  const [issue, setIssue] = useState('');
  useEffect(() => { setCategory(''); setAnswers({}); setCompleted([]); setIssue(''); }, [selected]);
  async function complete(article: Topic) {
    if (!edition) return;
    try { await studyRpc('study_mark_knowledge', { selected_day: edition.day, article_key: article.id }); setCompleted(current => [...current,article.id]); playSound('correct'); }
    catch (failure) { setIssue(message(failure)); }
  }
  const topics = edition?.knowledge.filter(topic => !category || topic.category===category) ?? [];
  const doneCount = edition?.knowledge.filter(topic => topic.completed || completed.includes(topic.id)).length ?? 0;
  return <div className="journey-page knowledge-page"><header className="knowledge-hero">
      <div className="knowledge-hero-copy"><span className="eyebrow"><Sparkles size={16}/> <UiText text={"Discover something new"}/></span><h1>GK &amp; Skills</h1>
        <p><UiText text={"Explore curious facts, try real-life skills, and collect a little win with every topic."}/></p>
        {edition && <div className="knowledge-hero-progress"><Trophy size={17}/><strong>{doneCount} of {edition.knowledge.length} explored</strong><span className="knowledge-progress-track"><i style={{width:edition.knowledge.length ? `${doneCount/edition.knowledge.length*100}%` : '0%'}}/></span></div>}
      </div><div className="knowledge-hero-art" aria-hidden="true"><Star className="knowledge-art-star star-one" fill="currentColor"/><Star className="knowledge-art-star star-two" fill="currentColor"/>
        <span className="knowledge-orbit orbit-one"/><span className="knowledge-orbit orbit-two"/><span className="knowledge-planet"><span className="knowledge-face"/></span><span className="knowledge-art-book"><BookOpen size={36}/></span></div>
    </header>
    {edition && <div className="edition-filters knowledge-filters"><EditionPicker edition={edition} selected={selected} change={setSelected} kind="knowledge"/>
      <label><UiText text={"Category"}/><select value={category} onChange={event => setCategory(event.target.value)}><option value=""><UiText text={"All topics"}/></option>
        {[...new Set(edition.knowledge.map(topic => topic.category))].map(value => <option key={value}>{value}</option>)}</select></label></div>}
    {(error || issue) && <div className="notice error" role="alert">{error || issue}<button className="text-button" onClick={reload}><UiText text={"Retry"}/></button></div>}
    {!edition && !error && <p role="status"><UiText text={"Loading topics…"}/></p>}
    {edition && !topics.length && <div className="knowledge-empty"><Compass size={42}/><h2><UiText text={"More discoveries are on the way"}/></h2><p><UiText text={"Choose an earlier date to keep exploring."}/></p></div>}
    {edition?.knowledge.some(topic => !topic.completed && !completed.includes(topic.id)) &&
      <SkipOptionalActivity key={edition.day} activity="daily_knowledge" edition={edition.day}/>}
    {topics.length>0 && <div className="knowledge-section-heading"><span><Globe2 size={20}/> <UiText text={"Explore the topics"}/></span><small>{topics.length} to discover</small></div>}
    <div className="daily-cards knowledge-topic-grid">{topics.map((topic,index) => {
      const finished = topic.completed || completed.includes(topic.id);
      return <article className={`knowledge-topic knowledge-color-${index%4}`} key={topic.id}><div className="knowledge-topic-top"><span className="topic-category"><Lightbulb size={16}/>{topic.category}</span>{finished && <span className="knowledge-done"><Check size={15}/> <UiText text={"Explored"}/></span>}</div>
        <div className="knowledge-topic-sticker" aria-hidden="true"><span>{['✦','✿','★','✧'][index%4]}</span></div>
        <h2>{topic.title}</h2><div className="device-actions"><p>{topic.summary}</p></div><details><summary><UiText text={"Read and practise"}/> <ChevronDown size={17}/></summary>
          {topic.paragraphs.map((part,index) => <p key={index}>{part}</p>)}<p><strong><UiText text={"Try it"}/></strong> {topic.action}</p>
          {topic.practice && <fieldset><legend>{topic.practice.prompt}</legend>{topic.practice.options.map((option,index) =>
            <label key={option}><input type="radio" name={topic.id} checked={answers[topic.id]===index}
              onChange={() => { setAnswers({ ...answers,[topic.id]:index }); playSound(index === topic.practice?.answer ? 'correct' : 'wrong'); }}/>{option}</label>)}
            {answers[topic.id]!==undefined && <p role="status"><strong>{answers[topic.id]===topic.practice.answer ? 'Correct' : 'Correct answer: '+topic.practice.options[topic.practice.answer]}</strong> {topic.practice.explanation}</p>}</fieldset>}
          <CurrentAffairsSource {...topic}/></details>
        <button className={finished ? 'button outline' : 'button primary'} disabled={finished} onClick={() => void complete(topic)}>{finished ? <><Check size={17}/> <UiText text={"Completed"}/></> : <><UiText text={"Mark as completed"}/> <ArrowRight size={16}/></>}</button>
      </article>;
    })}</div>
  </div>;
}
