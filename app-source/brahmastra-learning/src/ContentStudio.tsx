import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Archive, BookOpen, Check, ChevronLeft, ChevronRight, Clock, FileText, LayoutDashboard, ListChecks, Plus, Search, Sparkles } from 'lucide-react';
import {
  generateBatch, getUsers, getEntries, getHistory, getOverview, publishBatch, saveAutomation, saveEntry,
  type AdaptiveResult, type Category, type Entry, type EntryData, type EntryType, type GenerationSettings, type Overview, type Version, type UserList,
} from './adminApi';
import { levels } from './types';
import { message } from './ui';
import { supabase } from './api';
import { studyRpc } from './study';
import release from '../package.json';

const tabs = [
  { id: 'overview', text: 'Overview', icon: LayoutDashboard },
  { id: 'question', text: 'Question bank', icon: ListChecks },
  { id: 'lesson', text: 'Lessons', icon: BookOpen },
  { id: 'article', text: 'GK & skills', icon: FileText },
  { id: 'automation', text: 'Automation', icon: Sparkles },
  { id: 'users', text: 'Users & admins', icon: BookOpen },
] as const;
const categoryLabels: Record<Category, string> = { en: 'English', hi: 'Hindi', gk: 'General knowledge', current: 'Current affairs' };
const languageOptions: [string, string][] = [['en', 'English'], ['hi', 'Hindi']];
const questionOptions: [string, string][] = [...languageOptions, ['gk', 'GK'], ['skill', 'Life skills']];
const levelOptions: [string, string][] = levels.map(level => [level, level]);
const modes: [string, string][] = [['both', 'Daily and weekly'], ['daily', 'Daily quiz'], ['weekly', 'Weekly test']];
const lines = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean);
const timeLabel = (value: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value));

function blank(type: EntryType): EntryData {
  if (type === 'question') return { kind: 'en', level: 'Beginner', mode: 'both', options: ['', '', '', ''], answer: 0 };
  if (type === 'lesson') return { track: 'en', level: 'Beginner', position: 1000, minutes: 5, examples: [] };
  return { kind: 'GK', position: 1000, paragraphs: [] };
}

function TextField({ label, value = '', set, multiline, required = true, type = 'text' }: {
  label: string; value?: string; set: (value: string) => void; multiline?: boolean; required?: boolean; type?: string;
}) {
  return <label className="studio-field"><span>{label}</span>{multiline
    ? <textarea rows={3} required={required} value={value} onChange={event => set(event.target.value)} />
    : <input type={type} required={required} value={value} onChange={event => set(event.target.value)} />}</label>;
}

function SelectField({ label, options, value, set }: {
  label: string; options: [string, string][]; value?: string; set: (value: string) => void;
}) {
  return <label className="studio-field"><span>{label}</span><select value={value} onChange={event => set(event.target.value)}>
    {options.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
  </select></label>;
}

function NumberField({ label, value, set, min, max }: { label: string; value: number; set: (value: number) => void; min: number; max: number }) {
  return <label className="studio-field"><span>{label}</span><input type="number" required min={min} max={max} value={value}
    onChange={event => set(Number(event.target.value))} /></label>;
}

function Row({ children }: { children: ReactNode }) { return <div className="studio-fields">{children}</div>; }

export function ContentStudio({ onPublished }: { onPublished: () => void }) {
  const [tab, setTab] = useState<EntryType | 'automation' | 'users' | 'overview'>('overview');
  const [rows, setRows] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [selected, select] = useState<Entry[]>([]);
  const [editor, open] = useState<{ entry: Entry | null; type: EntryType } | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [courseCoverage, setCourseCoverage] = useState<Record<string,number>>({});
  const [health, setHealth] = useState<Record<string, number | null | Record<string, number>> | null>(null);
  const [vocabularyCount, setVocabularyCount] = useState<number | null>(null);
  const [revision, refresh] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    studyRpc<NonNullable<typeof health>>('admin_study_health').then(value => { if (active) setHealth(value); })
      .catch(failure => { if (active) setError(message(failure)); });
    getOverview().then(value => { if (active) setOverview(value); })
      .catch(failure => { if (active) setError(message(failure)); });
    supabase?.from('lessons').select('data').eq('published',true).then(({data,error}) => {
      if (!active) return;
      if (error) { setError(error.message); return; }
      const counts:Record<string,number>={};
      for(const row of data || []) {const key=`${row.data.track}:${row.data.level}`;counts[key]=(counts[key]||0)+1;}
      setCourseCoverage(counts);
    });
    supabase?.from('vocabulary').select('id',{count:'exact',head:true}).eq('published',true).then(({count,error}) => {
      if (active && !error) setVocabularyCount(count);
    });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (tab === 'automation' || tab === 'users' || tab === 'overview') return;
    let active = true;
    setLoading(true);
    getEntries(tab, statusFilter, search, page).then(result => {
      if (active) { setRows(result.entries); setTotal(result.total); }
    }).catch(failure => { if (active) { setRows([]); setTotal(0); setError(message(failure)); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tab, statusFilter, search, page, revision]);

  function changeTab(next: typeof tab) {
    setTab(next);
    setPage(0);
    setStatusFilter('');
    setQuery('');
    setSearch('');
    setError('');
    setNotice('');
    select([]);
    open(null);
  }

  async function approve() {
    setBusy(true);
    setError('');
    try {
      const count = await publishBatch(selected);
      select([]);
      setNotice(`${count} drafts published.`);
      refresh(value => value + 1);
      onPublished();
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  return <section className="studio">
    <section className="studio-release" aria-label="Live app update">
      <span className="studio-release-tag">Version {release.version}</span>
      <div><h2>Learning activity</h2><p>Monitor study-day completion, active time and common content editions.</p></div>
      <div className="studio-release-stats"><strong>{Object.values(courseCoverage).reduce((sum,count)=>sum+count,0)} lessons</strong><strong>{vocabularyCount ?? '—'} words</strong></div>
      {health && <><div className="journey-metrics">{[['Students',health.students],['Active in seven days',health.active],['Study days completed',health.study_days],['Study hours',health.study_hours],['Quiz editions',health.quiz_editions],['Word editions',health.word_editions],['GK & Skills editions',health.knowledge_editions]].map(([label,value]) => <div key={String(label)}><strong>{String(value)}</strong><span>{String(label)}</span></div>)}</div>
      <div className="device-actions">{['today','tomorrow'].map(period => {
        const edition = health[period] as Record<string,number> | null;
        return <small key={period}><strong>{period==='today'?'Today':'Tomorrow'}</strong> · {edition ? `${edition.quiz}/10 quiz questions · ${edition.words}/10 words · ${edition.knowledge} topics` : 'Edition pending'}</small>;
      })}</div></>}
    </section>
    <div className="studio-hero">
      <div><p className="studio-eyebrow">Brahmastra administration</p><h1>Content Studio</h1>
        <p>Monitor learning content, question coverage and the daily AI publishing pipeline.</p></div>
      <div className="studio-metrics">
        <div><strong>{overview?.drafts ?? '—'}</strong><span>Drafts to review</span></div>
        <div><strong>{overview?.questions ?? '—'}</strong><span>Published questions</span></div>
        <div><strong>{overview?.published ?? '—'}</strong><span>Published content</span></div>
      </div>
    </div>
    <nav className="studio-tabs" aria-label="Content Studio navigation">{tabs.map(({ id, text, icon: Icon }) =>
      <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => changeTab(id)}><Icon size={17} />{text}</button>)}</nav>
    {error && <p className="notice error" role="alert">{error}</p>}
    {notice && <p className="notice studio-success" role="status">{notice}</p>}
    {tab === 'overview' ? overview && <AdminOverview overview={overview} courseCoverage={courseCoverage} open={changeTab} /> : tab === 'users' ? <UsersPanel /> : tab === 'automation' ? <>
      {overview && <Automation key={JSON.stringify(overview.settings)} overview={overview} courseCoverage={courseCoverage} refresh={() => refresh(value => value + 1)} />}
      <GeminiUsage/>
    </> : editor ? <Editor key={editor.entry?.id ?? 'new'} type={editor.type} entry={editor.entry} close={() => open(null)}
      onSaved={(action) => {
        open(null);
        select([]);
        setNotice(action === 'draft' ? 'Draft saved.' : action === 'publish' ? 'Content published.' : 'Content archived.');
        refresh(value => value + 1);
        if (action !== 'draft') onPublished();
      }} /> : <div className="studio-panel">
      <div className="studio-heading"><div><h2>{tabs.find(item => item.id === tab)?.text}</h2>
        <p>{tab === 'question' ? 'Filter questions, schedule their use and see assignments from the last 30 days.' : 'Edit existing content or prepare something new.'}</p></div>
        <button className="button primary" onClick={() => open({ entry: null, type: tab })}><Plus size={17} /> New {tab}</button></div>
      <form className="studio-toolbar" onSubmit={event => { event.preventDefault(); setSearch(query.trim()); setPage(0); select([]); }}>
        <label className="studio-search"><Search size={17} /><input aria-label="Search content" placeholder="Search titles, levels or topics" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <button className="button outline">Search</button>
        <SelectField label="Status" value={statusFilter} options={[['', 'All statuses'], ['draft', 'Draft'], ['published', 'Published'], ['archived', 'Archived']]}
          set={value => { setStatusFilter(value); setPage(0); select([]); }} />
      </form>
      {selected.length > 0 && <button className="button primary" type="button" disabled={busy} onClick={() => void approve()}><Check size={17} /> Publish {selected.length} selected</button>}
      {loading ? <p role="status">Loading content…</p> : rows.length === 0 ? <p>No content matches these filters.</p> : <>
        <div className="studio-list">
          {rows.map(entry => <div className="studio-list-row" key={entry.id}>
            {entry.stage === 'draft' && entry.data.category !== 'Current affairs' && <input type="checkbox"
              aria-label={`Select ${entry.data.title || entry.data.prompt}`} checked={selected.some(item => item.id === entry.id)}
              onChange={event => select(items => event.target.checked ? [...items, entry] : items.filter(item => item.id !== entry.id))} />}
            <div className="studio-list-content"><button className="studio-entry-title" onClick={() => open({ entry, type: tab })}>{entry.data.title || entry.data.prompt}</button>
              <small>{[entry.data.track || entry.data.kind, entry.data.level, entry.data.topic || entry.data.category, entry.origin === 'gemini' ? 'Gemini' : undefined].filter(Boolean).join(' · ')}
                {entry.data.scheduledFor && ` · Scheduled ${entry.data.scheduledFor}`}</small></div>
            <div className="studio-entry-meta"><span className={`studio-status ${entry.stage}`}>{entry.stage}</span>
              {entry.data.category === 'Current affairs' && entry.stage === 'draft' && <small>Source review</small>}
              {entry.usage && <small>{entry.usage.daily} daily · {entry.usage.weekly} weekly</small>}</div>
          </div>)}
        </div>
        <div className="studio-pagination">
          <button className="button outline" type="button" disabled={page === 0} onClick={() => { setPage(page - 1); select([]); }}><ChevronLeft size={16} /> Previous</button>
          <span>{page * 20 + 1}–{Math.min((page + 1) * 20, total)} of {total}</span>
          <button className="button outline" type="button" disabled={(page + 1) * 20 >= total} onClick={() => { setPage(page + 1); select([]); }}>Next <ChevronRight size={16} /></button>
        </div>
      </>}
    </div>}
  </section>;
}

function CourseCoverage({ counts }: { counts:Record<string,number> }) { return <section className="studio-panel"><h2>Course depth</h2><p>AI fills levels below 10 published lessons during scheduled runs. Learners progress at their own pace.</p><div className="studio-coverage">{(['en','hi'] as const).flatMap(track => levels.map(level => <div key={track+level}><span>{track==='en'?'English':'Hindi'} · {level}</span><strong>{counts[`${track}:${level}`]||0}/10</strong></div>))}</div></section>; }

function AdminOverview({ overview, courseCoverage, open }: { overview: Overview; courseCoverage:Record<string,number>; open: (tab: EntryType | 'automation' | 'users' | 'overview') => void }) {
  const latest = overview.runs.find(run => run.scope === 'scheduled');
  const currentRetry = overview.runs.find(run => run.scope === 'refill');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const generatedToday = latest?.started_at && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(latest.started_at)) === today;
  const current = overview.coverage.filter(item => item.kind === 'current').reduce((sum, item) => sum + item.total, 0);
  return <div className="admin-overview">
    <section className="studio-panel"><div className="studio-heading"><div><h2>Daily publishing</h2>
      <p>Questions are shared across learners and rotated by language, level and recent practice.</p></div>
      <span className={`studio-status ${overview.settings.enabled && overview.settings.auto_language ? 'published' : 'draft'}`}>
        {overview.settings.enabled && overview.settings.auto_language ? 'Automatic · active' : 'Needs attention'}</span></div>
      <div className="admin-kpis">
        <div><small>Next scheduled time</small><strong>{overview.settings.run_time.slice(0, 5)} IST</strong></div>
        <div><small>Latest scheduled run</small><strong>{latest ? `${latest.status} · ${latest.count} items` : 'Waiting for first run'}</strong></div>
        <div><small>Current affairs in bank</small><strong>{current}</strong></div>
      </div>
      {currentRetry && <p className="admin-advisory">Generation retry: {currentRetry.status} · {currentRetry.count} questions · {timeLabel(currentRetry.started_at)}</p>}
      <p className="admin-advisory">{!overview.settings.enabled ? 'Daily generation is off. Enable it in Automation.'
        : !overview.settings.auto_language ? 'Questions are being drafted. Enable automatic publishing in Automation.'
        : latest?.status === 'failed' ? 'The latest generation failed. Check the run history and Gemini configuration.'
        : generatedToday && latest?.count === 0 ? 'Today’s run added no questions. Check source availability and generation history.'
        : current === 0 ? 'No sourced current affairs have passed checks yet. Check Gemini quota and sources; regular GK stays available.'
        : 'The schedule is active. New questions appear after validation and publishing.'}</p>
      <div className="studio-actions"><button className="button primary" onClick={() => open('automation')}>Manage automation</button>
        <button className="button outline" onClick={() => open('question')}>Open question bank</button></div>
    </section>
    <section className="studio-panel"><div className="studio-heading"><div><h2>Coverage by topic</h2><p>Published question counts guide what to create next.</p></div></div>
      <div className="studio-coverage">{overview.coverage.length ? overview.coverage.map(item =>
        <div key={item.kind + item.topic}><span>{categoryLabels[item.kind as Category] || item.kind} · {item.topic}</span><strong>{item.total}</strong></div>) : <p>Coverage will appear after questions are published.</p>}</div>
    </section>
    <CourseCoverage counts={courseCoverage}/>
    <section className="studio-panel"><h2>Recent generation</h2>{overview.runs.length ? overview.runs.slice(0, 5).map(run =>
      <div className="studio-history" key={run.id}><span>{timeLabel(run.started_at)} · {run.scope} · {run.count} items</span>
        <span className={`studio-status ${run.status === 'completed' ? 'published' : 'draft'}`}>{run.status}</span></div>) : <p>No runs yet.</p>}</section>
  </div>;
}

function Editor({ type, entry, close, onSaved }: {
  type: EntryType; entry: Entry | null; close: () => void; onSaved: (action: 'draft' | 'publish' | 'archive') => void;
}) {
  const [body, setBody] = useState<EntryData>({ ...blank(type), ...entry?.data });
  const [exampleText, setExampleText] = useState(() => (body.examples || []).map(pair => pair.join(' | ')).join('\n'));
  const [paragraphText, setParagraphText] = useState(() => (body.paragraphs || []).join('\n'));
  const [checklistText, setChecklistText] = useState(() => (body.speaking?.checklist || []).join('\n'));
  const [history, setHistory] = useState<Version[] | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [archiveReady, setArchiveReady] = useState(false);
  const [error, setError] = useState('');

  function field<K extends keyof EntryData>(key: K, value: EntryData[K]) {
    setBody(current => ({ ...current, [key]: value, ...(key === 'verified' ? {} : { verified: false }) }));
  }

  const writing = body.speaking;
  function sampleOptions() { return (body.options || []).filter(option => option.trim()); }
  function snapshot(): EntryData {
    if (type === 'lesson') return { ...body, examples: lines(exampleText).map(line => line.split('|').map(part => part.trim())),
      speaking: writing ? { ...writing, checklist: lines(checklistText) } : undefined };
    if (type === 'article') return { ...body, paragraphs: lines(paragraphText) };
    return { ...body, options: sampleOptions(), answer: (body.options || []).slice(0, body.answer).filter(option => option.trim()).length };
  }

  async function save(action: 'draft' | 'publish' | 'archive') {
    setBusy(true);
    setError('');
    try {
      if (action !== 'archive' && type === 'question' && !body.options?.[body.answer ?? 0]?.trim())
        throw new Error('Select a correct option with an answer.');
      await saveEntry(type, entry, snapshot(), action);
      onSaved(action);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  async function showHistory() {
    if (!entry) return;
    try { setHistory(await getHistory(entry.id)); }
    catch (failure) { setError(message(failure)); }
  }

  function restore(version: Version) {
    setBody({ ...blank(type), ...version.data, verified: false });
    setExampleText((version.data.examples || []).map(pair => pair.join(' | ')).join('\n'));
    setParagraphText((version.data.paragraphs || []).join('\n'));
    setChecklistText((version.data.speaking?.checklist || []).join('\n'));
    setHistory(null);
  }

  const title = body.title || body.prompt || `New ${type}`;
  const currentAffairs = body.category === 'Current affairs';
  return <div className="studio-panel">
    <button className="text-button studio-back" type="button" onClick={close}><ChevronLeft size={16} /> Back to list</button>
    <div className="studio-heading"><div><h2>{entry ? `Edit ${type}` : `New ${type}`}</h2>
      {entry && <p>Revision {entry.revision} · {entry.stage} · {timeLabel(entry.changed_at)}</p>}</div>
      <div className="studio-actions">
        {entry && <button className="button outline" type="button" onClick={() => void showHistory()}><Clock size={16} /> History</button>}
        <button className="button outline" type="button" aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? 'Hide preview' : 'Preview'}</button>
      </div>
    </div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {history && <section className="studio-preview"><h3>Version history</h3>{history.map(item => <div className="studio-history" key={item.revision}>
      <span>Revision {item.revision} · {item.stage} · {timeLabel(item.changed_at)}</span>
      <button type="button" className="text-button" onClick={() => restore(item)}>Load into editor</button>
    </div>)}</section>}
    {preview && <section className="studio-preview" aria-label="Learner preview"><h3>{title}</h3>
      <p>{body.summary || body.description}</p>
      {type === 'question' ? <ol>{sampleOptions().map((option, index) => <li key={index}>{option}</li>)}</ol> : <p>{body.explanation || paragraphText}</p>}
      {type === 'lesson' && <><p>{body.prompt}</p><p>{body.model}</p>{writing && <p>{writing.prompt}</p>}</>}
      {type === 'question' && <p>{body.explanation}</p>}</section>}
    <form className="studio-editor" onSubmit={(event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      void save(submitter?.value === 'publish' ? 'publish' : 'draft');
    }}>
      {type === 'question' ? <>
        <Row><SelectField label="Subject" options={questionOptions} value={body.kind} set={value => field('kind', value)} />
          <SelectField label="Quiz usage" options={modes} value={body.mode} set={value => {
            setBody(data => ({ ...data, mode: value, scheduledFor: value === 'both' ? undefined : data.scheduledFor, verified: false }));
          }} />
          {(body.kind === 'en' || body.kind === 'hi') && <SelectField label="Difficulty" options={levelOptions} value={body.level} set={value => field('level', value)} />}</Row>
        <Row><TextField label="Topic" value={body.topic} set={value => field('topic', value)} />
          {body.mode !== 'both' && <TextField label={body.mode === 'weekly' ? 'Scheduled Monday (optional)' : 'Scheduled date (optional)'} type="date" required={false} value={body.scheduledFor} set={value => field('scheduledFor', value)} />}</Row>
        <TextField label="Question" value={body.prompt} set={value => field('prompt', value)} multiline />
        <fieldset className="studio-options"><legend>Answer choices</legend>
          {Array.from({ length: 4 }, (_, index) => <div key={index} className="studio-option">
            <input type="radio" name="correct" aria-label={`Mark option ${index + 1} correct`} checked={body.answer === index} onChange={() => field('answer', index)} />
            <TextField label={`Option ${index + 1}`} value={body.options?.[index]} required={index < 2} set={value => {
              const options = Array.from({ length: 4 }, (_, slot) => slot === index ? value : body.options?.[slot] ?? '');
              field('options', options);
            }} />
          </div>)}
        </fieldset>
        <TextField label="Answer explanation" multiline value={body.explanation} set={value => field('explanation', value)} />
      </> : <>
        <TextField label="Title" value={body.title} set={value => field('title', value)} />
        <Row><NumberField label="Display order" value={body.position ?? 1000} set={value => field('position', value)} min={0} max={99999} />
          {type === 'lesson' ? <>
            <SelectField label="Language" options={languageOptions} value={body.track} set={value => field('track', value)} />
            <SelectField label="Level" options={levelOptions} value={body.level} set={value => field('level', value)} />
            <NumberField label="Minutes" value={body.minutes ?? 5} set={value => field('minutes', value)} min={1} max={60} />
          </> : <SelectField label="Content type" options={[['GK', 'General knowledge'], ['Skill', 'Life skill']]} value={body.kind} set={value => field('kind', value)} />}</Row>
        {type === 'lesson' ? <>
          <TextField label="Short description" value={body.description} set={value => field('description', value)} />
          <TextField label="Teaching explanation" value={body.explanation} set={value => field('explanation', value)} multiline />
          <TextField label="Examples (one example and explanation per line, separated by |)" value={exampleText} set={setExampleText} multiline required={false} />
          <TextField label="Writing task" value={body.prompt} set={value => field('prompt', value)} multiline />
          <TextField label="Model answer" value={body.model} set={value => field('model', value)} multiline />
          <label className="studio-toggle"><input type="checkbox" checked={Boolean(writing)} onChange={event =>
            field('speaking', event.target.checked ? { prompt: '', seconds: [20, 60], checklist: [] } : undefined)} /> Include speaking practice</label>
          {writing && <>
            <TextField label="Speaking prompt" value={writing.prompt} set={value => field('speaking', { ...writing, prompt: value })} />
            <Row><NumberField label="Minimum seconds" min={1} max={999} value={writing.seconds[0]} set={value => field('speaking', { ...writing, seconds: [value, writing.seconds[1]] })} />
              <NumberField label="Maximum seconds" min={1} max={999} value={writing.seconds[1]} set={value => field('speaking', { ...writing, seconds: [writing.seconds[0], value] })} /></Row>
            <TextField label="Self-review checklist (one item per line)" value={checklistText} set={setChecklistText} multiline />
          </>}
        </> : <>
          {!currentAffairs && <TextField label="Category" value={body.category} set={value => field('category', value)} />}
          <TextField label="Summary" value={body.summary} set={value => field('summary', value)} />
          <TextField label="Article paragraphs (one per line)" value={paragraphText} set={setParagraphText} multiline />
          <TextField label="Practical activity" value={body.action} set={value => field('action', value)} multiline />
        </>}
      </>}
      {type !== 'lesson' && <label className="studio-toggle"><input type="checkbox" checked={currentAffairs} onChange={event => field('category',
        event.target.checked ? 'Current affairs' : '')} /> This is current affairs content</label>}
      {currentAffairs && <section className="studio-preview" aria-label="Source verification">
        <h3>Verify the source</h3>
        <Row><TextField label="Source URL" value={body.source} set={value => field('source', value)} type="url" />
          <TextField label="Event date" value={body.eventDate} set={value => field('eventDate', value)} type="date" /></Row>
        {body.source?.startsWith('https://') && <a href={body.source} target="_blank" rel="noreferrer">Open {body.sourceTitle || 'source'}</a>}
        <label className="studio-toggle"><input type="checkbox" checked={Boolean(body.verified)} onChange={event => field('verified', event.target.checked)} />
          I checked that the source supports this content and the date.</label>
      </section>}
      <div className="studio-actions">
        <button className="button outline" type="submit" value="draft" disabled={busy}>Save draft</button>
        <button className="button primary" type="submit" value="publish" disabled={busy || (currentAffairs && !body.verified)}><Check size={17} /> Publish</button>
        {entry && entry.stage !== 'archived' && <button className="button outline" type="button" disabled={busy}
          onClick={() => archiveReady ? void save('archive') : setArchiveReady(true)}><Archive size={16} />{archiveReady ? 'Confirm archive' : 'Archive'}</button>}
      </div>
    </form>
  </div>;
}

function Automation({ overview, courseCoverage, refresh }: { overview: Overview; courseCoverage:Record<string,number>; refresh: () => void }) {
  const latestAdaptive = overview.runs.find(run => run.adaptive_result);
  const [settings, setSettings] = useState<GenerationSettings>(overview.settings);
  const [template, setTemplate] = useState<EntryType>('question');
  const [category, setCategory] = useState<Category>('en');
  const [level, setLevel] = useState('Beginner');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(operation: 'settings' | 'generate') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (operation === 'settings') {
        await saveAutomation(settings);
        setNotice('Automation settings saved.');
      } else {
        const result = await generateBatch({ type: template, category, topic: topic.trim() || undefined, level,
          count: template === 'question' ? count : 1 });
        setNotice(result?.skipped ? 'A run is active or today’s manual limit was reached.'
          : result?.count ? `${result.count} new drafts. Open the relevant content section to review them.`
          : 'No new drafts passed the checks. Try another topic or review the run history.');
      }
      refresh();
    } catch (failure) { setError(message(failure)); refresh(); }
    finally { setBusy(false); }
  }

  return <div className="studio-automation">
    {error && <p className="notice error" role="alert">{error}</p>}
    {notice && <p className="notice studio-success" role="status">{notice}</p>}
    <form className="studio-panel studio-editor" onSubmit={event => { event.preventDefault(); void run('settings'); }}>
      <div><h2>Daily generation</h2><p>Set a time in India Standard Time and cap how many questions Gemini can draft. The run requests only missing questions, up to 24 total.</p></div>
      <label className="studio-toggle"><input type="checkbox" checked={settings.enabled} onChange={event => setSettings({ ...settings, enabled: event.target.checked })} /> Run automatically every day</label>
      <TextField label="Generation time (IST)" type="time" value={settings.run_time.slice(0, 5)} set={value => setSettings({ ...settings, run_time: value })} />
      <Row>{(Object.keys(categoryLabels) as Category[]).map(id => <NumberField key={id} label={categoryLabels[id] + ' maximum'}
        value={settings.counts[id]} min={0} max={12} set={value => setSettings({ ...settings, counts: { ...settings.counts, [id]: value } })} />)}</Row>
      <label className="studio-toggle"><input type="checkbox" checked={settings.auto_language} onChange={event => setSettings({ ...settings, auto_language: event.target.checked })} />
        Automatically publish scheduled questions after format, duplicate and source checks</label>
      <p>Scheduled questions and up to four English/Hindi course lessons publish automatically after validation and duplicate checks. Manual generations stay in review. Recent current affairs must include a cited source. Up to five manual AI runs per day. Gemini quota can delay new content.</p>
      <div><button className="button primary" disabled={busy}>Save automation</button></div>
    </form>
    <form className="studio-panel studio-editor" onSubmit={event => { event.preventDefault(); void run('generate'); }}>
      <div><h2>Generate now</h2><p>Create drafts for a topic that your learners need to practise.</p></div>
      <Row><SelectField label="Generate" value={template} options={[['question', 'Questions'], ['lesson', 'Lesson'], ['article', 'GK article']]}
        set={value => { const type = value as EntryType; setTemplate(type); setCategory(type === 'article' ? 'gk' : 'en'); }} />
      {template !== 'article' && <SelectField label="Subject" value={category} options={
        template === 'lesson' ? languageOptions : Object.entries(categoryLabels) as [string, string][]} set={value => setCategory(value as Category)} />}
      {(category === 'en' || category === 'hi') && <SelectField label="Level" value={level} options={levelOptions} set={setLevel} />}
      {template === 'question' && <NumberField label="Questions to draft" value={count} set={setCount} min={1} max={12} />}</Row>
      <TextField label="Topic (optional)" value={topic} set={setTopic} required={false} />
      <div><button className="button primary" disabled={busy}><Sparkles size={16} /> Generate drafts</button></div>
    </form>
    {latestAdaptive?.adaptive_result && <AdaptiveRun result={latestAdaptive.adaptive_result} startedAt={latestAdaptive.started_at} />}
    <CourseCoverage counts={courseCoverage}/>
    <section className="studio-panel"><h2>Question coverage</h2><p>Published questions per subject and topic. Use this to spot gaps before generating more.</p>
      <div className="studio-coverage">{overview.coverage.map(item => <div key={item.kind + item.topic}><span>{categoryLabels[item.kind as Category] || item.kind} · {item.topic}</span><strong>{item.total}</strong></div>)}</div>
    </section>
    <section className="studio-panel"><h2>Recent generation runs</h2>
      {overview.runs.length ? overview.runs.map(run => <div key={run.id} className="studio-history">
        <span>{timeLabel(run.started_at)} · {run.scope} · {run.count} items</span><span className={`studio-status ${run.status === 'completed' ? 'published' : 'draft'}`}>{run.status}</span>
      </div>) : <p>No runs yet.</p>}
    </section>
  </div>;
}

function AdaptiveRun({ result, startedAt }: { result: AdaptiveResult; startedAt: string }) {
  const reasons: Record<string, string> = {
    rate_limit: 'Gemini rate limit (HTTP 429)',
    generation_error: 'Gemini generation failed',
    insufficient_cited_questions: 'Too few recent, cited questions passed checks',
    insufficient_valid_questions: 'Too few valid questions passed checks',
  };
  return <section className="studio-panel">
    <h2>Latest adaptive run</h2>
    <p>{timeLabel(startedAt)} · {result.requested} requested · {result.generated} generated · {result.published ?? 0} published</p>
    {result.requested === 0 && <p>Coverage targets met. No Gemini request was needed.</p>}
    {result.saved < result.generated && <p>Some generated items were duplicates or failed the bank checks.</p>}
    {result.reasons.map(reason => <p key={reason.category}>
      {categoryLabels[reason.category]} · {reasons[reason.code] || reason.code}
    </p>)}
    {result.jobs.length > 0 && <p>{result.jobs.map(job => `${categoryLabels[job.category]} · ${job.count} requested`).join(' | ')}</p>}
    {result.course && <p>Course lessons · {result.course.requested} requested · {result.course.generated} generated · {result.course.published} published{result.course.reasons.length ? ` · ${result.course.reasons.join(', ')}` : ''}</p>}
    {result.course?.vocabulary && <p>Daily words · {result.course.vocabulary.requested} requested · {result.course.vocabulary.published} published{result.course.vocabulary.error ? ` · ${result.course.vocabulary.error}` : ''}</p>}
    <div className="studio-coverage">{result.coverage.map(row =>
      <div key={row.category + row.level}>
        <span>{categoryLabels[row.category]}{row.level && ` · ${row.level}`}</span>
        <strong>Daily {row.daily}/{row.daily_target}{row.weekly_target > 0 && ` · Legacy bank ${row.weekly}/${row.weekly_target}`}</strong>
      </div>)}</div>
  </section>;
}

function UsersPanel() {
  const [list, setList] = useState<UserList | null>(null);
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getUsers(page, search).then(result => { if (active) { setList(result); setError(''); } })
      .catch(failure => { if (active) setError(message(failure)); });
    return () => { active = false; };
  }, [page, search]);
  return <section className="studio-panel">
    <div className="studio-heading"><div><h2>Users & admins</h2><p>Accounts and learning activity. Only approved admins can open this view.</p></div>
      <strong>{list?.admins ?? '—'} admins · {list?.total ?? '—'} users</strong></div>
    <form className="studio-toolbar" onSubmit={event => { event.preventDefault(); setPage(0); setSearch(query.trim()); }}>
      <label className="studio-search"><Search size={17} /><input aria-label="Search users" value={query} onChange={event => setQuery(event.target.value)} placeholder="Find an email" /></label>
      <button className="button outline">Search</button>
    </form>
    {error && <p className="notice error" role="alert">{error}</p>}
    {list?.users.length === 0 && <p>No matching accounts.</p>}
    {list?.users.map(user => <div className="studio-list-row" key={user.id}>
      <div className="studio-list-content"><strong>{user.email}</strong><small>Joined {timeLabel(user.created_at)} · Last sign in {user.last_sign_in_at ? timeLabel(user.last_sign_in_at) : 'never'}</small></div>
      <div className="studio-entry-meta"><span className={user.administrator ? 'studio-status published' : 'studio-status'}>{user.administrator ? 'Admin' : 'Learner'}</span>
        <small>{user.track === 'hi' ? 'Hindi' : 'English'} · {user.lessons} lessons · {user.quizzes} quizzes</small></div>
    </div>)}
    {list && <div className="studio-pagination"><button className="button outline" disabled={page===0} onClick={() => setPage(page-1)}>Previous</button>
      <span>{list.total ? page*20+1 : 0}–{Math.min((page+1)*20,list.total)} of {list.total}</span>
      <button className="button outline" disabled={(page+1)*20>=list.total} onClick={() => setPage(page+1)}>Next</button></div>}
  </section>;
}

type Usage = { feature:string; model:string; requests:number; errors:number; throttled:number;
  input_tokens:number; output_tokens:number; total_tokens:number };
function GeminiUsage() {
  const [usage,setUsage] = useState<Usage[] | null>(null);
  const [error,setError] = useState('');
  useEffect(() => {
    let active = true;
    studyRpc<Usage[]>('admin_gemini_usage').then(value => { if (active) setUsage(value); })
      .catch(failure => { if (active) setError(message(failure)); });
    return () => { active=false; };
  }, []);
  return <section className="studio-panel"><div className="studio-heading"><div><h2>Gemini API usage</h2>
    <p>Requests and provider-reported tokens in the last seven days.</p></div></div>
    {error && <p role="alert" className="inline-error">{error}</p>}
    {!usage && !error && <p role="status">Loading usage…</p>}
    {usage?.length===0 && <p>Usage appears here after the next AI request.</p>}
    {usage?.map(row => <div className="studio-list-row" key={row.feature+'-'+row.model}>
      <div className="studio-list-content"><strong>{row.feature}</strong><small>{row.model}</small>
        <small>{row.requests.toLocaleString()} requests · {row.errors.toLocaleString()} failures · {row.throttled.toLocaleString()} rate limits</small></div>
      <div className="studio-entry-meta"><strong>{row.total_tokens.toLocaleString()} tokens</strong>
        <small>{row.input_tokens.toLocaleString()} input · {row.output_tokens.toLocaleString()} output</small></div>
    </div>)}
  </section>;
}
