import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, Clock3, Globe, Lightbulb, Mic, Pencil, Sparkles, Square, Star, Volume2 } from 'lucide-react';
import { levels } from './types';
import lessonGuides from './lessonGuides.json';
import type { Article, Lesson, Track } from './types';
import { CurrentAffairsSource, BackButton, message, SpeakButton } from './ui';
import { supabase } from './api';
import { studyRpc } from './study';
import { useStudyTimer } from './useStudyTimer';
import { wavBase64 } from './audio';
import { prefetchSpeech, stopSpeech } from './speech';

type TutorFeedback = { score: number; passed: boolean; strengths: string[]; improvements: string[];
  corrected_example: string; next_prompt: string };

function LessonMascot() {
  return <div className="lesson-mascot" aria-hidden="true">
    <Star className="lesson-mascot-star" size={22} fill="currentColor" />
    <div className="lesson-mascot-book"><span className="lesson-mascot-eyes" /><span className="lesson-mascot-smile" /></div>
    <Pencil className="lesson-mascot-pencil" size={35} />
  </div>;
}

export function Lessons({ lessons, completed, track, setTrack, open }: {
  lessons: Lesson[]; completed: Set<string>; track: Track; setTrack: (track: Track) => void; open: (lesson: Lesson) => void;
}) {
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const list = lessons.filter((lesson) => lesson.track === track && (levelFilter === 'all' || lesson.level === levelFilter));
  return <>
    <header className="lesson-hero">
      <div><span className="eyebrow"><Sparkles size={16} /> Your learning adventure</span>
        <h1>Language lessons</h1><p>Practise one skill at a time with short, practical lessons.</p></div>
      <LessonMascot />
    </header>
    <div className="lesson-filters"><div className="segments" role="group" aria-label="Language track">
      <button aria-pressed={track === 'en'} onClick={() => setTrack('en')}>English</button>
      <button aria-pressed={track === 'hi'} onClick={() => setTrack('hi')}>हिन्दी</button>
    </div>
    <label>Course level<select value={levelFilter} onChange={event => setLevelFilter(event.target.value)}><option value="all">All levels</option>{levels.map(level => <option key={level}>{level}</option>)}</select></label></div>
    {levels.map((level) => {
      const group = list.filter((lesson) => lesson.level === level);
      if (!group.length) return null;
      return <section className="list-section lesson-chapter" key={level}>
        <div className="section-heading"><div><h2>{level}</h2><p>{group.filter((item) => completed.has(item.id)).length} of {group.length} completed</p></div></div>
        <div className="lesson-list">{group.map((lesson) => <button className="lesson-row illustrated-lesson-row" key={lesson.id} onClick={() => open(lesson)}>
          <span className={completed.has(lesson.id) ? 'row-icon mint' : 'row-icon violet'}>{completed.has(lesson.id) ? <Check size={21} /> : <BookOpen size={21} />}</span>
          <span className="row-text"><strong lang={track}>{lesson.title}</strong><small>{lesson.description}</small></span>
          <span className="row-time"><Clock3 size={15} /> {lesson.core_minutes ?? lesson.minutes} min</span><ArrowRight className="row-arrow" size={19} />
        </button>)}</div>
      </section>;
    })}
  </>;
}

export function LessonView({ lesson, done, back, complete, onNext, userId }: { lesson: Lesson; done: boolean; back: () => void; complete: () => Promise<void>; onNext?: () => void; userId: string | null }) {
  const draftKey = 'brahmastra-draft:' + (userId ?? 'guest') + ':' + lesson.id;
  const [answer, setAnswer] = useState(() => localStorage.getItem(draftKey) ?? '');
  const edited = useRef(false);
  const [saved, setSaved] = useState('');
  useStudyTimer(userId, lesson.id);
  function edit(value: string) {
    edited.current = true;
    setSaved('');
    localStorage.setItem(draftKey, value);
    setAnswer(value);
  }
  useEffect(() => {
    if (!userId || done || !edited.current) return;
    const timer = window.setTimeout(() => {
      void studyRpc('study_draft', { lesson_key: lesson.id, body: answer })
        .then(() => setSaved('Draft synced')).catch(() => setSaved('Draft saved on this device'));
    }, 700);
    return () => clearTimeout(timer);
  }, [userId, lesson.id, done, answer]);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  const [model, setModel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState('');
  const [feedback, setFeedback] = useState<TutorFeedback | null>(null);
  const [practicePrompt, setPracticePrompt] = useState('');
  const spokenPrompt = practicePrompt || lesson.prompt;
  const entry: { prompt: string; alternatePrompt?: string; outcome: string; method: string;
    example: string; check: string; hindiHint?: string } | undefined = lessonGuides[lesson.id as keyof typeof lessonGuides];
  const guide = entry?.prompt === lesson.prompt || entry?.alternatePrompt === lesson.prompt ? entry : undefined;
  const hindi = lesson.track === 'hi';
  useEffect(() => prefetchSpeech(spokenPrompt, lesson.track), [spokenPrompt, lesson.track]);
  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    void studyRpc<string | null>('study_draft', { lesson_key: lesson.id }).then(value => {
      if (active && !edited.current && value !== null && localStorage.getItem(draftKey) === null) setAnswer(value);
    }).catch(() => undefined);
    supabase.from('lesson_attempts').select('answer,feedback,status').eq('lesson_id',lesson.id)
      .order('created_at',{ascending:false}).limit(1).maybeSingle().then(({data}) => {
        if (active && data) {
          if (!edited.current) setAnswer(current => current || data.answer);
          if (data.feedback && (data.status==='passed'||data.status==='retry')) {
            setFeedback(data.feedback as TutorFeedback);
            if (data.status==='retry') setPracticePrompt((data.feedback as TutorFeedback).next_prompt);
          }
        }
      });
    return () => { active = false; };
  }, [lesson.id,userId,draftKey]);
  async function save() {
    setIssue('');
    setSaving(true);
    try {
      if (!supabase || !userId) throw new Error('Sign in for tutor feedback');
      if (!answer.trim()) throw new Error('Write an answer before checking your work');
      const { data, error } = await supabase.functions.invoke('learning-tutor', { body: { lessonId:lesson.id, answer:answer.trim() } });
      if (error || !data?.feedback) {
        let detail = data?.error;
        if (!detail && error && 'context' in error) {
          try { detail = (await (error.context as Response).json()).error; } catch { /* Use the generic error. */ }
        }
        throw new Error(detail || 'Tutor feedback is unavailable. Try again shortly.');
      }
      const next = data.feedback as TutorFeedback;
      setFeedback(next);
      setPracticePrompt(next.passed ? '' : next.next_prompt);
      if (next.passed && !done) { await complete(); localStorage.removeItem(draftKey); }
    }
    catch (failure) { setIssue(message(failure)); }
    finally { setSaving(false); }
  }
  return <div className="detail lesson-detail">
    <BackButton label="All lessons" onClick={back} />
    <header className="intro detail-title lesson-detail-hero">
      <div><p className="date-label"><BookOpen size={16} /> {lesson.track === 'en' ? 'English' : 'हिन्दी'} · {lesson.level} · {lesson.core_minutes ?? lesson.minutes} min</p>
      <h1 lang={lesson.track}>{lesson.title}</h1><p lang={guide ? lesson.track : undefined}>{guide?.outcome ?? lesson.description}</p></div>
      <LessonMascot />
    </header>
    <section className="panel lesson-panel lesson-pattern">
      <div className="panel-title"><h2>{hindi ? 'तरीका समझिए' : 'Learn the pattern'}</h2><SpeakButton text={lesson.examples.map(([line]) => line).join(". ")} lang={lesson.track} label="Listen to examples"/></div>
      <div className="device-actions"><p lang={lesson.track}>{guide?.method ?? lesson.explanation}</p><SpeakButton text={guide?.method ?? lesson.explanation} lang={lesson.track}/></div>
      {guide && <div className="lesson-worked-example" lang={lesson.track}>
        <h3>{hindi ? 'समझाया हुआ उदाहरण' : 'Worked example'}</h3>
        <p>{guide.example}</p>
      </div>}
      {guide?.hindiHint && <details className="lesson-hindi-hint" lang="hi">
        <summary>हिंदी में समझें</summary><p>{guide.hindiHint}</p>
      </details>}
      <div className="examples">{lesson.examples.map(([first, second]) => <div key={first}><strong lang={lesson.track}>{first}</strong><small>{second}</small></div>)}</div>
    </section>
    <section className="panel lesson-panel lesson-practice">
      <h2>{hindi ? 'खुद लिखकर देखिए' : 'Try it yourself'}</h2>
      <p lang={lesson.track}>{spokenPrompt}</p>
      <div className="listening-controls"><SpeakButton text={spokenPrompt} lang={lesson.track} label="Listen to question"/>
        <SpeakButton text={spokenPrompt} lang={lesson.track} label="Listen slowly" rate={.68}/></div>
      {guide && !practicePrompt && <p className="lesson-self-check" lang={lesson.track}>
        <strong>{hindi ? 'भेजने से पहले' : 'Before you submit'}</strong> {guide.check}
      </p>}
      <label className="input-label">{hindi ? 'आपका जवाब' : 'Your answer'}<textarea ref={answerRef} value={answer} onChange={(event) => edit(event.target.value)} rows={4} maxLength={2000}
        lang={lesson.track} inputMode="text" autoComplete="off" placeholder={lesson.track === 'hi' ? 'यहाँ लिखिए…' : 'Write your answer here…'} /></label>
      {saved && <small role="status">{saved}</small>}
      {lesson.track === 'hi' && <div className="hindi-keyboard" aria-label="Hindi writing keyboard"><small>हिन्दी अक्षर · फ़ोन पर अपने हिन्दी कीबोर्ड का भी उपयोग करें</small><div>{'अ आ इ ई उ ऊ ए ऐ ओ औ क ख ग घ च छ ज झ ट ठ ड ढ त थ द ध न प फ ब भ म य र ल व स ह ा ि ी ु ू े ै ो ौ ं ः ् ।'.split(' ').map(char =>
        <button type="button" key={char} onClick={() => { const box=answerRef.current; const start=box?.selectionStart??answer.length; const end=box?.selectionEnd??start; edit(answer.slice(0,start)+char+answer.slice(end)); requestAnimationFrame(() => { box?.focus(); box?.setSelectionRange(start+char.length,start+char.length); }); }}>{char}</button>)}</div></div>}
      <p className="lesson-assessment-note" lang={lesson.track}>
        {hindi ? 'लिखित आकलन में 80% मिलने पर अगला पाठ खुलेगा।' : 'Score 80% on this writing assessment to unlock the next lesson.'}
      </p>
      <div className="device-actions">
        <button className="button primary" disabled={saving || !answer.trim()} onClick={save}>
          <Check size={19} />{saving ? 'Checking your answer…' : done ? 'Get more feedback' : 'Submit assessment'}
        </button>
        {done && onNext && <button className="button outline" onClick={onNext}>Next lesson <ArrowRight size={17} /></button>}
      </div>
      {issue && <p className="inline-error" role="alert">{issue}</p>}
      <button className="text-button" onClick={() => setModel(!model)} aria-expanded={model}>{model ? 'Hide sample answer' : 'Show sample answer'}</button>
      {model && <div className="sample-answer" lang={lesson.track}>{lesson.model}<SpeakButton text={lesson.model} lang={lesson.track}/></div>}
      {feedback && <div className="tutor-feedback" role="status"><h3>{feedback.passed ? 'Practice passed' : 'Keep practising'} · {feedback.score}/100</h3>
        <p><strong>What worked</strong> {feedback.strengths.join(' ')}</p>
        <p><strong>Improve next</strong> {feedback.improvements.join(' ')}</p>
        <p><strong>Example revision</strong> {feedback.corrected_example}</p>
        {!feedback.passed && <p><strong>Try this next</strong> {feedback.next_prompt}</p>}
        <small>AI feedback can make mistakes. Compare it with the lesson example.</small></div>}
    </section>
    <ListeningPractice lesson={lesson} userId={userId}/>
    <RecordAnswer lesson={lesson} userId={userId}/>
  </div>;
}

function ListeningPractice({ lesson, userId }: { lesson: Lesson; userId: string | null }) {
  const [result, setResult] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const options = [...new Set(lesson.examples.map(([sample]) => sample))].sort((a,b) => a.localeCompare(b,lesson.track));
  const sample = lesson.examples[0]?.[0];
  if (options.length<2 || !sample) return null;
  async function check(value: string) {
    setChecking(true); setError(''); setResult(null);
    try { setResult(userId ? await studyRpc<boolean>('study_listening_check',{ lesson_key:lesson.id,picked:value }) : value===sample); }
    catch (failure) { setError(message(failure)); }
    finally { setChecking(false); }
  }
  return <section className="panel lesson-panel listening-panel"><h2>Listening check</h2><p>Play the sentence, then choose what you heard. You can replay it slowly as many times as you need.</p>
    <div className="listening-controls"><SpeakButton text={sample} lang={lesson.track} label="Play sentence"/>
      <SpeakButton text={sample} lang={lesson.track} label="Play slowly" rate={.68}/></div>
    <fieldset className="listening-choices"><legend>Which sentence did you hear?</legend>
      {options.map((value,index) => <div className="listening-choice" key={value}>
        <button className="button outline" type="button" disabled={checking} lang={lesson.track} onClick={() => void check(value)}>
          <strong>{String.fromCharCode(65+index)}</strong><span>{value}</span>
        </button><SpeakButton text={value} lang={lesson.track} label={`Hear option ${String.fromCharCode(65+index)}`} rate={.78}/>
      </div>)}
    </fieldset>
    {result!==null && <p role="status">{result?'Correct. Listening check complete.':'Listen again and try another answer.'}</p>}
    {error && <p className="inline-error" role="alert">{error}</p>}
  </section>;
}

type SpeakingFeedback = { understandable:boolean; pronunciation:number; fluency:number; content:number; coaching:string; practice:string };
function RecordAnswer({ lesson, userId }: { lesson: Lesson; userId: string | null }) {
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const recordingUrl = useRef('');
  const audioBlob = useRef<Blob | null>(null);
  const [coach, setCoach] = useState<SpeakingFeedback | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (!supabase || !userId) return;
    let live = true;
    supabase.from('speaking_attempts').select('feedback').eq('lesson_id',lesson.id).not('feedback','is',null)
      .order('created_at',{ascending:false}).limit(1).maybeSingle().then(({data}) => {
        if (live && data?.feedback) setCoach(data.feedback as SpeakingFeedback);
      });
    return () => { live = false; };
  }, [userId,lesson.id]);
  async function requestCoach() {
    if (!supabase || !audioBlob.current) return;
    setChecking(true); setIssue('');
    try {
      const audio = await wavBase64(audioBlob.current);
      const { data, error } = await supabase.functions.invoke('speaking-coach',{ body:{lessonId:lesson.id,audio} });
      if (error || !data?.feedback) {
        const detail = error && 'context' in error ? await (error.context as Response).json().catch(() => null) : null;
        throw new Error(detail?.error || 'Speaking feedback is unavailable.');
      }
      setCoach(data.feedback as SpeakingFeedback);
    } catch (failure) { setIssue(message(failure)); }
    finally { setChecking(false); }
  }
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [url, setUrl] = useState('');
  const [issue, setIssue] = useState('');
  const [duration, setDuration] = useState<number | null>(null);
  const [reviewed, setReviewed] = useState<number[]>([]);
  const speaking = lesson.speaking;
  const cap = Math.min(90,speaking ? speaking.seconds[1] + 15 : 45);
  const feedback = duration === null || !speaking ? '' : duration < speaking.seconds[0]
    ? 'Try adding one concrete example before you finish.'
    : duration > speaking.seconds[1]
      ? 'Try shortening the background or removing a repeated point.'
      : 'You reached the suggested duration. Listen back and use the checklist.';
  function release() {
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }
  useEffect(() => () => {
    mounted.current = false;
    if (recorder.current?.state === 'recording') recorder.current.stop();
    release();
    if (recordingUrl.current) URL.revokeObjectURL(recordingUrl.current);
  }, []);
  async function record() {
    setIssue('');
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Recording is unavailable here. Use a supported browser over HTTPS.');
      stopSpeech();
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { input.getTracks().forEach((track) => track.stop()); return; }
      stream.current = input;
      const next = new MediaRecorder(input);
      const chunks: Blob[] = [];
      const startedAt = performance.now();
      next.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      next.onstop = () => {
        release();
        if (!mounted.current) return;
        if (chunks.length) {
          if (recordingUrl.current) URL.revokeObjectURL(recordingUrl.current);
          audioBlob.current = new Blob(chunks, { type: next.mimeType });
          recordingUrl.current = URL.createObjectURL(audioBlob.current);
          setUrl(recordingUrl.current);
          setDuration(Math.max(1, Math.round((performance.now() - startedAt) / 1000)));
          setReviewed([]);
        }
        setActive(false);
      };
      next.onerror = () => {
        if (!mounted.current) return;
        setIssue('Recording stopped. Please try again.');
        setActive(false);
        release();
      };
      recorder.current = next;
      next.start();
      setActive(true);
      timeout.current = setTimeout(() => { if (next.state === 'recording') next.stop(); }, cap * 1000);
    } catch (failure) {
      release();
      if (mounted.current) setIssue(failure instanceof DOMException && failure.name === 'NotAllowedError'
        ? 'Microphone permission was declined. You can keep practising without a recording.' : message(failure));
    } finally { if (mounted.current) setStarting(false); }
  }
  return <section className="panel lesson-panel">
    <h2>Say it aloud</h2><small lang={lesson.track}>{lesson.track === 'hi' ? 'बोलने का वैकल्पिक अभ्यास' : 'Optional speaking practice'}</small>
    {speaking && <p lang={lesson.track}>{speaking.prompt}</p>}
    <p>{speaking ? `Aim for ${speaking.seconds[0]}–${speaking.seconds[1]} seconds. ` : `Record up to ${cap} seconds. `}
      {userId ? 'Listen back on this device. If you request AI feedback, the recording is sent to Gemini for analysis and your feedback is saved.' : 'Listen back on this device.'}</p>
    <button className="button outline" disabled={starting || checking} onClick={() => active ? recorder.current?.stop() : void record()}>
      {active ? <Square size={17} /> : <Mic size={17} />}{active ? 'Stop recording' : starting ? 'Opening microphone…' : url ? 'Record again' : 'Record answer'}
    </button>
    {url && <audio className="recording" controls src={url} aria-label="Your practice recording" />}
    {duration !== null && <p className="record-feedback" role="status">Recording length {duration}s. {feedback}</p>}
    {userId && url && !active && <button className="button outline" disabled={checking} onClick={() => void requestCoach()}>{checking?'Checking pronunciation…':'Get AI speaking feedback'}</button>}
    {coach && <div className="tutor-feedback" role="status"><h3>Speaking feedback</h3>
      {coach.understandable && <p>Pronunciation {coach.pronunciation}/100 · Fluency {coach.fluency}/100 · Task {coach.content}/100</p>}
      <p>{coach.coaching}</p><p>{coach.practice}</p></div>}
    {speaking && <fieldset className="speaking-checklist">
      <legend>Speaking self-check</legend>
      {speaking.checklist.map((item, index) => <label lang={lesson.track} key={item}>
        <input type="checkbox" checked={reviewed.includes(index)} onChange={(event) => setReviewed((previous) =>
          event.target.checked ? [...previous, index] : previous.filter((value) => value !== index))} />
        <span>{item}</span>
      </label>)}
    </fieldset>}
    {issue && <p className="inline-error" role="alert">{issue}</p>}
  </section>;
}

export function Knowledge({ articles, preference }: { articles: Article[]; preference?: 'gk' | 'current' | 'both' }) {
  const [filter, setFilter] = useState<'All' | 'GK' | 'Skill'>('All');
  const [current, setCurrent] = useState<Article | null>(null);
  if (current) return <div className="detail knowledge-page">
    <BackButton label="All articles" onClick={() => setCurrent(null)} />
    <div className="knowledge-detail-hero"><p className="date-label"><Lightbulb size={16} />{current.category}</p><h1>{current.title}</h1><p>{current.summary}</p><span className="knowledge-detail-sticker" aria-hidden="true">✦</span></div>
    <section className="panel lesson-panel knowledge-reading">{current.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      <h2>Put it into practice</h2><p>{current.action}</p><CurrentAffairsSource {...current} /></section>
  </div>;
  const visible = articles.filter((article) => filter === 'All' || filter === article.kind);
  return <div className="knowledge-page">
    <header className="knowledge-hero"><div className="knowledge-hero-copy"><span className="eyebrow"><Sparkles size={16}/> A world to explore</span><h1>GK &amp; Skills</h1><p>Find surprising facts and useful skills. Pick a topic and give it a try!</p></div>
      <div className="knowledge-hero-art" aria-hidden="true"><Star className="knowledge-art-star star-one" fill="currentColor"/><Star className="knowledge-art-star star-two" fill="currentColor"/>
        <span className="knowledge-orbit orbit-one"/><span className="knowledge-orbit orbit-two"/><span className="knowledge-planet"><span className="knowledge-face"/></span><span className="knowledge-art-book"><BookOpen size={36}/></span></div></header>
    <div className="segments knowledge-tabs" role="group" aria-label="Topic filter">{(['All', 'GK', 'Skill'] as const).map((kind) =>
      <button key={kind} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{kind === 'All' ? 'All topics' : kind === 'GK' ? 'General knowledge' : 'Practical skills'}</button>)}</div>
    <div className="knowledge-section-heading"><span><Globe size={20}/> Choose a discovery</span><small>{visible.length} topics</small></div>
    <div className="article-grid knowledge-article-grid">
      {visible.map((article,index) => <button className={`article-card knowledge-article knowledge-color-${index%4}`} key={article.id} onClick={() => { setCurrent(article); window.scrollTo(0, 0); }}>
        <span className={'row-icon ' + (article.kind === 'GK' ? 'mint' : 'peach')}>{article.kind === 'GK' ? <Globe size={22} /> : <Lightbulb size={22} />}</span>
        <span className="knowledge-article-sticker" aria-hidden="true">{['✦','✿','★','✧'][index%4]}</span><small>{article.category}</small><strong>{article.title}</strong><span>{article.summary}</span><span className="card-link">Read & practise <ArrowRight size={17} /></span>
      </button>)}
    </div>
  </div>;
}
