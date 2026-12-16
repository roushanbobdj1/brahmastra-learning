import { UiText, useUiLanguage } from './learnerLanguage';
import { playSound } from './appSound';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ClipboardCheck, Copy, FilePenLine, Lock } from 'lucide-react';
import {
  applicationCount, applicationLesson, maximumDraftLength, passScore, rubric, rubricKeys,
  type ApplicationLanguage, type ApplicationResult,
} from '../supabase/functions/_shared/application-course';
import { supabase } from './api';
import './writing-practice.css';

const copy = {
  en: {
    title: 'Application Writing', intro: 'Learn to write professional applications for school, work and everyday needs.',
    language: 'Course language', level: 'Level', pickLevel: 'Choose an application', format: 'How to write it',
    sample: 'Professional example', sampleHint: 'Replace names, dates, references and attachments with your own details. Check whether the recipient requires an official form.',
    copy: 'Copy example', copied: 'Copied', copyError: 'Select the example text to copy it.',
    nextTest: 'Start writing test', practiceAgain: 'Retake test', lock: 'Pass the previous level to unlock this test.',
    progress: (passed: number) => `${passed} of ${applicationCount} levels passed`,
    passRule: `Score ${passScore}% or higher to unlock the next level.`,
    loading: 'Loading your progress…', loadError: 'Progress could not be loaded.', reload: 'Reload progress',
    test: 'Writing test', back: 'Back to lesson', answer: 'Write your application',
    testHint: 'Write the complete application from memory. Use fictional names and references for this test.',
    check: 'Check with AI', checking: 'AI is reviewing your application…', retry: 'Revise and retry',
    pass: 'Passed', fail: 'Needs revision', next: 'Next level', complete: 'Course complete. You passed all 50 levels.',
    sections: ['Recipient and date', 'Subject and greeting', 'Request and supporting details', 'Closing and signature'],
    recipient: (name: string) => `Address the application to ${name}. Add the organisation or branch and the date.`,
    subject: 'Write a short subject stating the action you need. Follow it with a respectful greeting.',
    closing: (identifier: string) => `End with a courteous closing, your name and the relevant reference: ${identifier.toLowerCase()}.`,
    criteria: { format: 'Format', content: 'Task and details', language: 'Language and clarity', tone: 'Professional tone' },
    errors: {
      wait: 'Wait 30 seconds between submissions, then try again.',
      busy: 'The AI checker is busy. Try again shortly.',
      locked: 'Pass the previous level to unlock this test.',
      auth: 'Sign in again to submit your test.',
      retry: 'The AI checker is temporarily unavailable. Your answer is still here. Wait at least a minute before trying again.',
      unavailable: 'The AI checker is temporarily unavailable. Your answer is still here.',
    },
  },
  hi: {
    title: 'आवेदन लेखन', intro: 'विद्यालय, कार्यस्थल और रोज़मर्रा की ज़रूरतों के लिए औपचारिक आवेदन लिखना सीखें।',
    language: 'पाठ्यक्रम की भाषा', level: 'स्तर', pickLevel: 'आवेदन का प्रकार चुनें', format: 'लिखने का तरीका',
    sample: 'व्यावसायिक उदाहरण', sampleHint: 'अपने नाम, तारीख, संदर्भ और वास्तविक संलग्नक भरें। यदि संस्था का निर्धारित प्रपत्र है, तो उसकी जानकारी लें।',
    copy: 'उदाहरण कॉपी करें', copied: 'कॉपी किया गया', copyError: 'कॉपी करने के लिए उदाहरण का पाठ चुनें।',
    nextTest: 'लेखन परीक्षा शुरू करें', practiceAgain: 'फिर से परीक्षा दें', lock: 'इस परीक्षा के लिए पिछला स्तर पास करें।',
    progress: (passed: number) => `${applicationCount} में से ${passed} स्तर उत्तीर्ण`,
    passRule: `अगला स्तर खोलने के लिए कम से कम ${passScore}% अंक प्राप्त करें।`,
    loading: 'आपकी प्रगति लोड हो रही है…', loadError: 'प्रगति लोड नहीं हो सकी।', reload: 'प्रगति फिर लोड करें',
    test: 'लेखन परीक्षा', back: 'पाठ पर लौटें', answer: 'अपना आवेदन लिखें',
    testHint: 'याद से पूरा आवेदन लिखें। परीक्षा में काल्पनिक नाम और संदर्भ दें।',
    check: 'एआई से जाँचें', checking: 'एआई आपके आवेदन की जाँच कर रहा है…', retry: 'सुधारकर दोबारा जाँचें',
    pass: 'उत्तीर्ण', fail: 'सुधार आवश्यक', next: 'अगला स्तर', complete: 'पाठ्यक्रम पूरा हुआ। आपने सभी 50 स्तर पास कर लिए।',
    sections: ['प्राप्तकर्ता और दिनांक', 'विषय और संबोधन', 'अनुरोध और सहायक विवरण', 'समापन और हस्ताक्षर'],
    recipient: (name: string) => `${name} को संबोधित करें। संस्था या शाखा और दिनांक लिखें।`,
    subject: 'विषय में अपेक्षित कार्रवाई संक्षेप में लिखें। फिर आदरपूर्ण संबोधन दें।',
    closing: (identifier: string) => `विनम्र समापन के बाद अपना नाम और संबंधित जानकारी दें। यहाँ अपेक्षित जानकारी है ${identifier}।`,
    criteria: { format: 'प्रारूप', content: 'अनुरोध और विवरण', language: 'भाषा और स्पष्टता', tone: 'औपचारिक शैली' },
    errors: {
      wait: 'दो प्रयासों के बीच 30 सेकंड रुकें और फिर कोशिश करें।',
      busy: 'एआई जाँच सेवा व्यस्त है। थोड़ी देर बाद कोशिश करें।',
      locked: 'इस परीक्षा के लिए पिछला स्तर पास करें।',
      auth: 'परीक्षा जमा करने के लिए फिर से साइन इन करें।',
      retry: 'एआई जाँच अभी उपलब्ध नहीं है। आपका उत्तर यहीं है। फिर से कोशिश करने से पहले कम से कम एक मिनट रुकें।',
      unavailable: 'एआई जाँच अभी उपलब्ध नहीं है। आपका उत्तर यहीं है।',
    },
  },
};

type TrackProgress = Record<ApplicationLanguage, number>;
type Lesson = NonNullable<ReturnType<typeof applicationLesson>>;
const emptyProgress: TrackProgress = { en: 0, hi: 0 };
const catalog = Array.from({ length: applicationCount }, (_, index) => index + 1);

function sampleFor(lesson: Lesson, language: ApplicationLanguage) {
  if (language === 'hi') {
    return `सेवा में,
${lesson.recipient}
[संस्था या शाखा का नाम, शहर]
दिनांक: [दिनांक]

विषय: ${lesson.title}

महोदय/महोदया,

${lesson.body}

धन्यवाद।
सादर,
[आपका नाम]
[${lesson.identifier}]`;
  }
  return `Date: [Date]

To
${lesson.recipient}
[Organisation or branch, city]

Subject: ${lesson.title}

Dear Sir or Madam,

${lesson.body}

Thank you for your consideration.

Yours faithfully,
[Your name]
[${lesson.identifier}]`;
}

export function WritingPractice({ userId }: { userId: string }) {
  const [language, setLanguage] = useState<ApplicationLanguage>('en');
  const [selection, setSelection] = useState<Partial<TrackProgress>>({});
  const [progress, setProgress] = useState<TrackProgress>(emptyProgress);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [testing, setTesting] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const lessonHeading = useRef<HTMLHeadingElement>(null);
  const displayLanguage=useUiLanguage();
  const labels = copy[displayLanguage==='both'?language:displayLanguage];
  const passed = progress[language];
  const level = selection[language] ?? Math.min(passed + 1, applicationCount);
  const lesson = applicationLesson(level, language)!;
  const sample = sampleFor(lesson, language);
  const locked = level > passed + 1;

  useEffect(() => {
    const controller = new AbortController();
    async function loadProgress() {
      try {
        if (!supabase) throw new Error();
        const { data, error } = await supabase.from('application_writing_progress')
          .select('language,passed_levels').eq('user_id', userId).abortSignal(controller.signal);
        if (error) throw error;
        if (controller.signal.aborted) return;
        const loaded = { ...emptyProgress };
        for (const row of data) {
          if (row.language === 'en' || row.language === 'hi') loaded[row.language as ApplicationLanguage] = row.passed_levels;
        }
        setProgress(loaded);
        setLoadState('ready');
      } catch {
        if (!controller.signal.aborted) setLoadState('error');
      }
    }
    void loadProgress();
    return () => controller.abort();
  }, [userId, reloadKey]);

  function returnToLesson(next?: number) {
    if (next !== undefined) setSelection(previous => ({ ...previous, [language]: next }));
    setTesting(false);
    requestAnimationFrame(() => lessonHeading.current?.focus());
  }

  async function copyExample() {
    try {
      await navigator.clipboard.writeText(sample);
      setCopyStatus(labels.copied);
    } catch {
      setCopyStatus(labels.copyError);
    }
  }

  if (testing) return <ApplicationTest language={language} lesson={lesson} goBack={returnToLesson}
    onGraded={passedLevels => setProgress(previous => ({ ...previous, [language]: Math.max(previous[language], passedLevels) }))}/>;

  const formatDetails = [
    labels.recipient(lesson.recipient), labels.subject,
    lesson.guidance,
    labels.closing(lesson.identifier),
  ];

  return <section className="writing-page" lang={language}>
    <header className="writing-hero">
      <div><h1>{labels.title}</h1><p>{labels.intro}</p></div>
      <FilePenLine size={64} strokeWidth={1.3} aria-hidden="true"/>
    </header>

    <div className="writing-course">
      <div className="writing-toolbar">
        <div className="segments" role="group" aria-label={labels.language}>
          <button type="button" aria-pressed={language === 'en'} onClick={() => { setLanguage('en'); setCopyStatus(''); }}><UiText text={"English"}/></button>
          <button type="button" lang="hi" aria-pressed={language === 'hi'} onClick={() => { setLanguage('hi'); setCopyStatus(''); }}>हिन्दी</button>
        </div>
        <label className="writing-picker">{labels.pickLevel}
          <select value={level} onChange={event => {
            setSelection({ ...selection, [language]: Number(event.target.value) });
            setCopyStatus('');
          }}>
            {catalog.map(number => <option key={number} value={number}>
              {number}. {applicationLesson(number, language)?.title}
            </option>)}
          </select>
        </label>
      </div>
      {loadState === 'loading' && <p role="status">{labels.loading}</p>}
      {loadState === 'error' && <div className="writing-actions">
        <p role="alert">{labels.loadError}</p>
        <button type="button" className="button outline" onClick={() => { setLoadState('loading'); setReloadKey(key => key + 1); }}>{labels.reload}</button>
      </div>}
      {loadState === 'ready' && <div className="writing-progress">
        <span>{passed === applicationCount ? labels.complete : labels.progress(passed)}</span>
        <progress aria-label={labels.progress(passed)} value={passed} max={applicationCount}/>
      </div>}
    </div>

    <article className="writing-workspace">
      <header className="writing-lesson-heading">
        <p>{labels.level} {level} / {applicationCount} · {lesson.category}</p>
        <h2 tabIndex={-1} ref={lessonHeading}>{lesson.title}</h2>
      </header>
      <section className="writing-format">
        <h3><BookOpen size={18} aria-hidden="true"/>{labels.format}</h3>
        <ol>{labels.sections.map((title, index) => <li key={title}><strong>{title}</strong><p>{formatDetails[index]}</p></li>)}</ol>
      </section>
      <section className="writing-example">
        <div className="writing-actions">
          <h3>{labels.sample}</h3>
          <button type="button" className="button outline" onClick={() => void copyExample()}><Copy size={16} aria-hidden="true"/>{labels.copy}</button>
        </div>
        <p>{labels.sampleHint}</p>
        <pre>{sample}</pre>
        {copyStatus && <p role="status">{copyStatus}</p>}
      </section>
      <footer className="writing-test-entry">
        <p>{loadState === 'ready' && locked ? labels.lock : labels.passRule}</p>
        <button type="button" className="button primary" disabled={locked || loadState !== 'ready'} onClick={() => {
          setSelection({ ...selection, [language]: level });
          setCopyStatus('');
          setTesting(true);
        }}>
          {locked ? <Lock size={17} aria-hidden="true"/> : <ClipboardCheck size={17} aria-hidden="true"/>}
          {level <= passed ? labels.practiceAgain : labels.nextTest}
        </button>
      </footer>
    </article>
  </section>;
}

function ApplicationTest({ language, lesson, goBack, onGraded }: {
  language: ApplicationLanguage;
  lesson: Lesson;
  goBack: (next?: number) => void;
  onGraded: (passedLevels: number) => void;
}) {
  const [draft, setDraft] = useState('');
  const [result, setResult] = useState<ApplicationResult>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const answerField = useRef<HTMLTextAreaElement>(null);
  const displayLanguage=useUiLanguage();
  const labels = copy[displayLanguage==='both'?language:displayLanguage];

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => { if (result) resultHeading.current?.focus(); }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || pending || !draft.trim()) return;
    setPending(true);
    setError('');
    try {
      const { data, error: failure } = await supabase.functions.invoke<ApplicationResult>('application-writing', {
        body: { language, level: lesson.level, draft: draft.trim() },
      });
      if (failure || !data) {
        const payload = await failure?.context?.json?.().catch(() => null);
        const code = payload?.error;
        setError(typeof code === 'string' && Object.hasOwn(labels.errors, code)
          ? labels.errors[code as keyof typeof labels.errors] : labels.errors.unavailable);
        return;
      }
      onGraded(data.passedLevels);
      setResult(data);
      playSound(data.score >= passScore ? 'pass' : 'retry');
    } catch {
      setError(labels.errors.unavailable);
    } finally {
      setPending(false);
    }
  }

  const passed = result !== undefined && result.score >= passScore;
  return <section className="writing-page" lang={language}>
    <div><button type="button" className="button outline" disabled={pending} onClick={() => goBack()}>
      <ArrowLeft size={17} aria-hidden="true"/>{labels.back}
    </button></div>
    <article className="writing-workspace">
      <header className="writing-lesson-heading">
        <p>{labels.test} · {labels.level} {lesson.level}/{applicationCount}</p>
        <h1 tabIndex={-1} ref={heading}>{lesson.title}</h1>
      </header>
      <p className="writing-scenario">{lesson.scenario}</p>
      <form className="writing-test-form" onSubmit={submit}>
        <label className="writing-draft">{labels.answer}
          <textarea ref={answerField} rows={12} required maxLength={maximumDraftLength} readOnly={pending || !!result}
            aria-describedby="writing-test-hint" value={draft} onChange={event => setDraft(event.target.value)}/>
        </label>
        <p id="writing-test-hint">{labels.testHint} {labels.passRule}</p>
        {!result && <button type="submit" className="button primary" disabled={pending || !draft.trim()}>
          <ClipboardCheck size={17} aria-hidden="true"/>{labels.check}
        </button>}
        {pending && <p role="status">{labels.checking}</p>}
        {error && <p role="alert">{error}</p>}
      </form>
      {result && <section className="writing-result">
        <h2 tabIndex={-1} ref={resultHeading}>{passed && <Check size={21} aria-hidden="true"/>}{result.score}% · {passed ? labels.pass : labels.fail}</h2>
        <dl>{rubricKeys.map(key => <div key={key}>
          <dt>{labels.criteria[key]} <strong>{result.marks[key]}/{rubric[key]}</strong></dt>
          <dd>{result.feedback[key]}</dd>
        </div>)}</dl>
        {passed && lesson.level === applicationCount && <p>{labels.complete}</p>}
        <div className="writing-actions">
          {!passed && <button type="button" className="button primary" onClick={() => {
            setResult(undefined);
            requestAnimationFrame(() => answerField.current?.focus());
          }}>{labels.retry}</button>}
          {passed && lesson.level < applicationCount && <button type="button" className="button primary"
            onClick={() => goBack(lesson.level + 1)}>{labels.next}<ArrowRight size={17} aria-hidden="true"/></button>}
        </div>
      </section>}
    </article>
  </section>;
}
