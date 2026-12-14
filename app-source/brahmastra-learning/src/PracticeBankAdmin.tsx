import { useEffect, useState, type FormEvent } from 'react';
import { studyRpc } from './study';
import { message } from './ui';

type Cell = { step: number; language: 'en' | 'hi'; total: number };
type BankQuestion = { id: string; question: { prompt: string; options: string[]; explanation: string; revision: string; curriculum_day?: number; skill?: string }; answer: string; source: string };
type Coverage = { cells: Cell[]; today: { done: number; generated: number; failed: number } };
const blank = () => ({ prompt: '', options: ['', '', '', ''], explanation: '', revision: '', curriculum_day: 1, skill: '' });

export function PracticeBankAdmin() {
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [step, setStep] = useState(1);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState(blank);
  const [answer, setAnswer] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([studyRpc<Coverage>('admin_practice_coverage'),
      studyRpc<BankQuestion[]>('admin_practice_questions', { step_key: step,lang_key: language })])
      .then(([a,b]) => { if (live) { setCoverage(a); setQuestions(b); setError(''); } })
      .catch(failure => { if (live) setError(message(failure)); });
    return () => { live = false; };
  }, [step,language,revision]);
  const target = coverage?.cells.find(cell => cell.step===step && cell.language===language);
  function edit(item: BankQuestion) {
    if (!['manual','gemini'].includes(item.source) || item.question.options?.length !== 4) return;
    setSelected(item.id);
    setDraft({ prompt:item.question.prompt,options:item.question.options,
      explanation:item.question.explanation,revision:item.question.revision,
      curriculum_day:item.question.curriculum_day ?? 1,skill:item.question.skill ?? '' });
    setAnswer(item.question.options.indexOf(item.answer));
  }
  async function save(event: FormEvent) {
    event.preventDefault(); setWorking(true); setError(''); setNotice('');
    try {
      await studyRpc('admin_save_practice_question', { step_key:step,lang_key:language,
        question_data:{ ...draft,type:'mcq',reviewed:true },answer_index:answer,question_id:selected });
      setDraft(blank()); setSelected(null); setAnswer(0); setNotice('Practice question saved.');
      setRevision(value => value+1);
    } catch (failure) { setError(message(failure)); }
    finally { setWorking(false); }
  }
  return <div className="studio-panel"><h2>Practice question bank</h2>
    <p>All 150 steps need at least 60 questions per language for the largest daily goal. Only questions within the step’s curriculum count as covered. Beginner AI drafts require review before use.</p>
    <div className="journey-metrics"><div><strong>{coverage?.cells.filter(cell => cell.total>=60).length ?? '—'}/300</strong><span>Covered step and language cells</span></div>
      <div><strong>{coverage?.today?.generated ?? '—'}/750</strong><span>Gemini questions today</span></div>
      <div><strong>{coverage?.today?.failed ?? '—'}</strong><span>Failed generation steps</span></div></div>
    <div className="studio-fields"><label>Step<select value={step} onChange={event => setStep(Number(event.target.value))}>
      {Array.from({length:150},(_,index) => <option key={index+1} value={index+1}>{index+1}</option>)}</select></label>
      <label>Language<select value={language} onChange={event => setLanguage(event.target.value as 'en'|'hi')}>
        <option value="en">English</option><option value="hi">हिन्दी</option></select></label>
      <strong>{target?.total ?? '—'} questions</strong></div>
    {error && <p className="inline-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <details><summary>Questions in this step</summary><div className="studio-coverage">{questions.map(item =>
      <div key={item.id}><span>{item.question.prompt.slice(0,110)} <small>· {item.source}</small></span>
        {['manual','gemini'].includes(item.source) && item.question.options?.length===4 &&
          <button className="text-button" onClick={() => edit(item)}>{item.source==='manual' ? 'Edit' : 'Review'}</button>}</div>)}</div></details>
    <form className="studio-editor" onSubmit={event => void save(event)}><h3>{selected ? 'Edit manual question' : 'Add practice question'}</h3>
      <label>Curriculum day within this level<input type="number" required min={1} max={30} value={draft.curriculum_day}
        onChange={event => setDraft(value => ({...value,curriculum_day:Number(event.target.value)}))}/></label>
      <label>Skill or topic<input required minLength={3} value={draft.skill}
        onChange={event => setDraft(value => ({...value,skill:event.target.value}))}/></label>
      <p>Saving confirms that the wording, vocabulary and topic are suitable for this step. Beginner entry questions should test recognition with simple choices.</p>
      <label>Prompt<textarea required minLength={20} value={draft.prompt} onChange={event => setDraft(value => ({...value,prompt:event.target.value}))}/></label>
      {draft.options.map((option,index) => <label key={index}>Option {index+1}<input required value={option} onChange={event => setDraft(value => {
        const options=[...value.options]; options[index]=event.target.value; return {...value,options};
      })}/></label>)}
      <label>Correct option<select value={answer} onChange={event => setAnswer(Number(event.target.value))}>{[0,1,2,3].map(index => <option key={index} value={index}>{index+1}</option>)}</select></label>
      <label>Explanation<textarea required minLength={25} value={draft.explanation} onChange={event => setDraft(value => ({...value,explanation:event.target.value}))}/></label>
      <label>Revision note<input required minLength={10} value={draft.revision} onChange={event => setDraft(value => ({...value,revision:event.target.value}))}/></label>
      <div className="device-actions"><button className="button primary" disabled={working}>{working ? 'Saving…' : 'Save question'}</button>
        {selected && <button className="button outline" type="button" onClick={() => {setSelected(null);setDraft(blank());}}>Cancel edit</button>}</div>
    </form>
  </div>;
}
