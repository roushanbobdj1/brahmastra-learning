import {useLiveData} from './liveSync';
import { SmartAIControl } from './SmartAIControl';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Archive, Users, Check, ChevronLeft, ChevronRight, Clock, FileText, LayoutDashboard, ListChecks, Plus, Search, Sparkles, RefreshCw, ArrowRight, Layers3, ShieldCheck } from 'lucide-react';
import {
  generateBatch, getUsers, getEntries, getHistory, getOverview, publishBatch, saveAutomation, saveEntry,
  type AdaptiveResult, type Category, type Entry, type EntryData, type EntryType, type GenerationSettings, type Overview, type Version, type UserList,
} from './adminApi';
import { levels } from './types';
import { message } from './ui';
import { supabase } from './api';
import { studyRpc } from './study';
import release from '../package.json';
import { PracticeBankAdmin } from './PracticeBankAdmin';
import {AdminDashboardOverview,type StudioTab,type StudyHealth} from './AdminDashboardOverview';
import './admin-console.css';

const tabs = [
  { id: 'overview', text: 'Overview', icon: LayoutDashboard },
  { id: 'question', text: 'Question bank', icon: ListChecks },
  { id: 'practice', text: 'Practice bank', icon: Layers3 },
  { id: 'article', text: 'GK & skills', icon: FileText },
  { id: 'automation', text: 'Automation', icon: Sparkles },
  { id: 'users', text: 'Users & admins', icon: Users },
] as const;
const categoryLabels: Record<Category, string> = { en: 'English', hi: 'Hindi', gk: 'General knowledge', current: 'Current affairs' };
const questionOptions: [string, string][] = [['en', 'English'], ['hi', 'Hindi'], ['gk', 'GK'], ['skill', 'Life skills']];
const levelOptions: [string, string][] = levels.map(level => [level, level]);
const modes: [string, string][] = [['both', 'Daily and weekly'], ['daily', 'Daily quiz'], ['weekly', 'Weekly test']];
const lines = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean);
const timeLabel = (value: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value));

function blank(type: EntryType): EntryData {
  if (type === 'question') return { kind: 'en', level: 'Beginner', mode: 'both', options: ['', '', '', ''], answer: 0 };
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
  const [tab, setTab] = useState<StudioTab>('overview');
  const [rows, setRows] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [selected, select] = useState<Entry[]>([]);
  const [editor, open] = useState<{ entry: Entry | null; type: EntryType } | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [health, setHealth] = useState<StudyHealth | null>(null);
  const [overviewLoading,setOverviewLoading]=useState(true);
  const [overviewErrors,setOverviewErrors]=useState<string[]>([]);
  const [lastSnapshot,setLastSnapshot]=useState<string|null>(null);
  const [vocabularyCount, setVocabularyCount] = useState<number | null>(null);
  const [revision, refresh] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const {admin:liveVersion}=useLiveData();
  const [snapshotLiveVersion,setSnapshotLiveVersion]=useState(0);
  const [autoRevision,setAutoRevision]=useState(0);
  const consumedLive=useRef(0);
  const listLiveVersion=!editor&&!selected.length&&!busy?liveVersion:0;
  useEffect(()=>{if(tab==='overview'&&liveVersion>consumedLive.current){consumedLive.current=liveVersion;setAutoRevision(v=>v+1);}},[tab,liveVersion]);

  useEffect(() => {
    let active=true;
    setOverviewLoading(true);setOverviewErrors([]);
    const vocab=async()=>{
      if(!supabase)throw new Error('Unavailable');
      const {count,error}=await supabase.from('vocabulary').select('id',{count:'exact',head:true}).eq('published',true);
      if(error)throw error;return count;
    };
    void Promise.allSettled([studyRpc<StudyHealth>('admin_study_health'),getOverview(),vocab()]).then(([a,b,c])=>{
      if(!active)return;
      const errors:string[]=[];
      if(a.status==='fulfilled')setHealth(a.value);else{setHealth(null);errors.push('Learning activity');}
      if(b.status==='fulfilled')setOverview(b.value);else{setOverview(null);errors.push('Editorial overview');}
      if(c.status==='fulfilled')setVocabularyCount(c.value);else{setVocabularyCount(null);errors.push('Vocabulary count');}
      setOverviewErrors(errors);setOverviewLoading(false);setLastSnapshot(new Date().toISOString());setSnapshotLiveVersion(liveVersion);consumedLive.current=Math.max(consumedLive.current,liveVersion);
    });
    return()=>{active=false;};
  },[revision,autoRevision]);

  useEffect(() => {
    if (tab === 'automation' || tab === 'users' || tab === 'overview' || tab === 'practice') return;
    let active = true;
    setLoading(true);
    getEntries(tab, statusFilter, search, page).then(result => {
      if (active) { setRows(result.entries); setTotal(result.total); }
    }).catch(failure => { if (active) { setRows([]); setTotal(0); setError(message(failure)); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tab, statusFilter, search, page, revision,listLiveVersion]);

  function changeTab(next: StudioTab, initialStatus='') {
    setTab(next);
    setPage(0);
    setStatusFilter(initialStatus);
    setQuery('');
    setSearch('');
    setError('');
    setNotice('');
    select([]);
    open(null);
    window.scrollTo(0,0);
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

  const descriptions:Record<StudioTab,string>={overview:'Monitor learner activity, publishing and question coverage.',question:'Review, search, schedule and publish quiz questions.',practice:'Manage the 150-step bilingual practice bank.',article:'Maintain general knowledge and life skills content.',automation:'Control publishing schedules, refill jobs and AI quotas.',users:'Inspect registered accounts and learning activity.'};
  const actions=[{label:'Review quiz drafts',detail:'Filter unpublished questions',Icon:ListChecks,target:'question' as const,filter:'draft'},{label:'Review article drafts',detail:'Filter unpublished articles',Icon:FileText,target:'article' as const,filter:'draft'},{label:'Practice bank',detail:'Inspect coverage & questions',Icon:Layers3,target:'practice' as const,filter:''},{label:'AI automation',detail:'Schedules, quotas & history',Icon:Sparkles,target:'automation' as const,filter:''}];
  return <section className="studio admin-console">
    <aside className="console-sidebar"><span className="console-nav-label">WORKSPACE</span><nav className="console-nav" aria-label="Content Studio navigation">{tabs.map(({id,text,icon:Icon})=><button key={id} type="button" aria-current={tab===id?'page':undefined} onClick={()=>changeTab(id)}><Icon size={19} aria-hidden="true"/><span>{text}</span></button>)}</nav><div className="console-sidebar-foot"><strong><ShieldCheck size={14}/> Admin workspace</strong><small>Version {release.version}</small></div></aside>
    <div className="console-body">
    <header className="console-page-head"><div className="console-page-copy"><span className="console-breadcrumb">Administration <ChevronRight size={14}/> {tabs.find(item=>item.id===tab)?.text}</span><h1>{tab==='overview'?'Admin overview':tabs.find(item=>item.id===tab)?.text}</h1><p>{descriptions[tab]}</p></div>
    <div className="console-refresh"><button type="button" className="button outline" disabled={overviewLoading} onClick={()=>refresh(v=>v+1)}><RefreshCw size={16}/>{overviewLoading?'Refreshing…':'Refresh data'}</button><small role="status">{overviewLoading?'Loading snapshot':lastSnapshot?(overviewErrors.length?'Last refresh attempt: ':'Refreshed: ')+timeLabel(lastSnapshot)+' IST':'No snapshot yet'}</small></div></header>
    {tab!=='overview'&&tab!=='users'&&liveVersion>snapshotLiveVersion&&<div className="console-live-note">New server activity detected. Open Overview or use Refresh data to update the snapshot. Active editor and automation inputs are protected.</div>}
    {overviewErrors.length>0&&<div className="console-load-note" role="alert"><strong>Some overview data is unavailable.</strong> {overviewErrors.join(' · ')}. Unavailable values show dashes. Use Refresh data to retry.</div>}
    {tab==='overview'&&<div className="console-quick-grid" aria-label="Quick actions">{actions.map(({label,detail,Icon,target,filter})=><button type="button" className="console-quick" key={label} onClick={()=>changeTab(target,filter)}><Icon size={21}/><span><strong>{label}</strong><small>{detail}</small></span><ArrowRight size={15}/></button>)}</div>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {notice && <p className="notice studio-success" role="status">{notice}</p>}
    {tab === 'practice' ? <PracticeBankAdmin/> : tab === 'overview' ? <AdminDashboardOverview overview={overview} health={health} vocabularyCount={vocabularyCount} open={changeTab}/> : tab === 'users' ? <UsersPanel revision={revision+liveVersion}/> : tab === 'automation' ? <>
      {overview && <Automation key={JSON.stringify(overview.settings)} overview={overview} refresh={() => refresh(value => value + 1)} />}
      <SmartAIControl/>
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
        <button className="button primary" onClick={() => open({ entry: null, type: tab as EntryType })}><Plus size={17} /> New {tab}</button></div>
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
              <small>{[entry.data.kind, entry.data.level, entry.data.topic || entry.data.category, entry.origin === 'gemini' ? 'Gemini' : undefined].filter(Boolean).join(' · ')}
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
    </div>
  </section>;
}

function Editor({ type, entry, close, onSaved }: {
  type: EntryType; entry: Entry | null; close: () => void; onSaved: (action: 'draft' | 'publish' | 'archive') => void;
}) {
  const [body, setBody] = useState<EntryData>({ ...blank(type), ...entry?.data });
  const [paragraphText, setParagraphText] = useState(() => (body.paragraphs || []).join('\n'));
  const [history, setHistory] = useState<Version[] | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [archiveReady, setArchiveReady] = useState(false);
  const [error, setError] = useState('');
  function field<K extends keyof EntryData>(key: K, value: EntryData[K]) {
    setBody(current => ({ ...current, [key]: value, ...(key === 'verified' ? {} : { verified: false }) }));
  }
  function snapshot(): EntryData {
    if (type === 'article') return { ...body, paragraphs: lines(paragraphText) };
    const options = (body.options || []).filter(option => option.trim());
    return { ...body, options, answer: (body.options || []).slice(0, body.answer).filter(option => option.trim()).length };
  }
  async function save(action: 'draft' | 'publish' | 'archive') {
    setBusy(true); setError('');
    try {
      if (action !== 'archive' && type === 'question' && !body.options?.[body.answer ?? 0]?.trim())
        throw new Error('Select a correct option with an answer.');
      await saveEntry(type, entry, snapshot(), action); onSaved(action);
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
    setParagraphText((version.data.paragraphs || []).join('\n')); setHistory(null);
  }
  const title = body.title || body.prompt || `New ${type}`;
  const currentAffairs = body.category === 'Current affairs';
  return <div className="studio-panel">
    <button className="text-button studio-back" type="button" onClick={close}><ChevronLeft size={16}/> Back to list</button>
    <div className="studio-heading"><div><h2>{entry ? `Edit ${type}` : `New ${type}`}</h2>
      {entry && <p>Revision {entry.revision} · {entry.stage} · {timeLabel(entry.changed_at)}</p>}</div>
      <div className="studio-actions">{entry && <button className="button outline" onClick={() => void showHistory()}><Clock size={16}/> History</button>}
        <button className="button outline" aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? 'Hide preview' : 'Preview'}</button></div></div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {history && <section className="studio-preview"><h3>Version history</h3>{history.map(item => <div className="studio-history" key={item.revision}>
      <span>Revision {item.revision} · {item.stage} · {timeLabel(item.changed_at)}</span>
      <button className="text-button" onClick={() => restore(item)}>Load into editor</button></div>)}</section>}
    {preview && <section className="studio-preview"><h3>{title}</h3><p>{body.summary}</p>
      {type === 'question' ? <ol>{body.options?.filter(Boolean).map((option,index) => <li key={index}>{option}</li>)}</ol>
        : <p>{paragraphText}</p>}{type === 'question' && <p>{body.explanation}</p>}</section>}
    <form className="studio-editor" onSubmit={(event: FormEvent<HTMLFormElement>) => {
      event.preventDefault(); const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      void save(submitter?.value === 'publish' ? 'publish' : 'draft');
    }}>
      {type === 'question' ? <>
        <Row><SelectField label="Subject" options={questionOptions} value={body.kind} set={value => field('kind',value)}/>
          <SelectField label="Quiz usage" options={modes} value={body.mode} set={value => field('mode',value)}/>
          {(body.kind === 'en' || body.kind === 'hi') && <SelectField label="Difficulty" options={levelOptions} value={body.level} set={value => field('level',value)}/>}</Row>
        <Row><TextField label="Topic" value={body.topic} set={value => field('topic',value)}/>
          {body.mode !== 'both' && <TextField label="Scheduled date (optional)" type="date" required={false} value={body.scheduledFor} set={value => field('scheduledFor',value)}/>}</Row>
        <TextField label="Question" value={body.prompt} set={value => field('prompt',value)} multiline/>
        <fieldset className="studio-options"><legend>Answer choices</legend>{Array.from({length:4},(_,index) => <div key={index} className="studio-option">
          <input type="radio" name="correct" aria-label={`Mark option ${index+1} correct`} checked={body.answer === index} onChange={() => field('answer',index)}/>
          <TextField label={`Option ${index+1}`} value={body.options?.[index]} required={index<2} set={value => {
            const options=Array.from({length:4},(_,slot) => slot === index ? value : body.options?.[slot] ?? ''); field('options',options);
          }}/></div>)}</fieldset>
        <TextField label="Answer explanation" multiline value={body.explanation} set={value => field('explanation',value)}/>
      </> : <>
        <TextField label="Title" value={body.title} set={value => field('title',value)}/>
        <Row><NumberField label="Display order" value={body.position ?? 1000} set={value => field('position',value)} min={0} max={99999}/>
          <SelectField label="Content type" options={[["GK","General knowledge"],["Skill","Life skill"]]} value={body.kind} set={value => field('kind',value)}/></Row>
        {!currentAffairs && <TextField label="Category" value={body.category} set={value => field('category',value)}/>}
        <TextField label="Summary" value={body.summary} set={value => field('summary',value)}/>
        <TextField label="Article paragraphs (one per line)" value={paragraphText} set={setParagraphText} multiline/>
        <TextField label="Practical activity" value={body.action} set={value => field('action',value)} multiline/>
      </>}
      <label className="studio-toggle"><input type="checkbox" checked={currentAffairs} onChange={event => field('category',event.target.checked ? 'Current affairs' : '')}/>
        This is current affairs content</label>
      {currentAffairs && <section className="studio-preview"><h3>Verify the source</h3><Row>
        <TextField label="Source URL" value={body.source} set={value => field('source',value)} type="url"/>
        <TextField label="Event date" value={body.eventDate} set={value => field('eventDate',value)} type="date"/></Row>
        {body.source?.startsWith('https://') && <a href={body.source} target="_blank" rel="noreferrer">Open source</a>}
        <label className="studio-toggle"><input type="checkbox" checked={Boolean(body.verified)} onChange={event => field('verified',event.target.checked)}/>
          I checked that the source supports this content and the date.</label></section>}
      <div className="studio-actions"><button className="button outline" type="submit" value="draft" disabled={busy}>Save draft</button>
        <button className="button primary" type="submit" value="publish" disabled={busy || (currentAffairs && !body.verified)}><Check size={17}/> Publish</button>
        {entry && entry.stage !== 'archived' && <button className="button outline" type="button" disabled={busy}
          onClick={() => archiveReady ? void save('archive') : setArchiveReady(true)}><Archive size={16}/>{archiveReady ? 'Confirm archive' : 'Archive'}</button>}</div>
    </form>
  </div>;
}

function Automation({ overview, refresh }: { overview: Overview; refresh: () => void }) {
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
      <p>Daily quiz and GK content uses this schedule. The practice generator has its own bounded schedule and uses the approved starter bank when Gemini is unavailable.</p>
      <div><button className="button primary" disabled={busy}>Save automation</button></div>
    </form>
    <form className="studio-panel studio-editor" onSubmit={event => { event.preventDefault(); void run('generate'); }}>
      <div><h2>Generate now</h2><p>Create drafts for a topic that your learners need to practise.</p></div>
      <Row><SelectField label="Generate" value={template} options={[['question', 'Questions'], ['article', 'GK article']]}
        set={value => { const type = value as EntryType; setTemplate(type); setCategory(type === 'article' ? 'gk' : 'en'); }} />
      {template !== 'article' && <SelectField label="Subject" value={category} options={
        Object.entries(categoryLabels) as [string, string][]} set={value => setCategory(value as Category)} />}
      {(category === 'en' || category === 'hi') && <SelectField label="Level" value={level} options={levelOptions} set={setLevel} />}
      {template === 'question' && <NumberField label="Questions to draft" value={count} set={setCount} min={1} max={12} />}</Row>
      <TextField label="Topic (optional)" value={topic} set={setTopic} required={false} />
      <div><button className="button primary" disabled={busy}><Sparkles size={16} /> Generate drafts</button></div>
    </form>
    {latestAdaptive?.adaptive_result && <AdaptiveRun result={latestAdaptive.adaptive_result} startedAt={latestAdaptive.started_at} />}
    <section className="studio-panel"><h2>Practice generation</h2><p>See per-step coverage and today's run status in the Practice bank tab.</p></section>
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
    <div className="studio-coverage">{result.coverage.map(row =>
      <div key={row.category + row.level}>
        <span>{categoryLabels[row.category]}{row.level && ` · ${row.level}`}</span>
        <strong>Daily {row.daily}/{row.daily_target}{row.weekly_target > 0 && ` · Legacy bank ${row.weekly}/${row.weekly_target}`}</strong>
      </div>)}</div>
  </section>;
}

function UsersPanel({revision}:{revision:number}) {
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
  }, [page, search,revision]);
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
        <small>{user.track === 'hi' ? 'Hindi' : 'English'} · {user.quizzes} quizzes</small></div>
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
