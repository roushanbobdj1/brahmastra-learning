import { useState } from 'react';
import { BookOpen, Feather, Mail, PencilLine, Search, Sparkles, Star } from 'lucide-react';
import { writingCategories, writingGuides, writingOpenings, writingTopics, type WritingLanguage } from './writingTopics';
import './writing-practice.css';

const copy = {
  en: {
    title: 'Letter & Application Practice', intro: 'Pick a situation, follow the format and write your own draft.',
    language: 'Writing language', category: 'Category', all: 'All formats', search: 'Find a topic', format: 'Format',
    tips: 'Writing tips', opening: 'Start your letter', example: 'Read a sample letter', draft: 'Your draft', placeholder: 'Start writing here…',
    saved: 'Draft saved on this device', storageError: 'Draft could not be saved on this device.',
    noTopics: 'No topics match your search.', choose: 'Choose a topic to start writing.',
    formalSample: '24 Park Road, Jaipur\n14 December 2026\nThe Principal, Green Valley School\n\nSubject: Application for sick leave\n\nDear Principal,\nI am unwell and request leave on 14 and 15 December. I will ask a classmate for notes and submit the missed work when I return.\n\nThank you for considering my request.\nYours faithfully,\nAarav, Class 8',
    personalSample: '24 Park Road, Jaipur\n14 December 2026\n\nDear Riya,\nThank you for helping me revise before the test. Your practice questions helped me understand the topic. I hope we can study together again soon.\n\nWith love,\nAarav',
  },
  hi: {
    title: 'पत्र और आवेदन अभ्यास', intro: 'एक विषय चुनें, प्रारूप देखें और अपना पत्र लिखें।',
    language: 'लेखन की भाषा', category: 'श्रेणी', all: 'सभी प्रारूप', search: 'विषय खोजें', format: 'प्रारूप',
    tips: 'लेखन के सुझाव', opening: 'पत्र की शुरुआत', example: 'उदाहरण पत्र पढ़ें', draft: 'आपका मसौदा', placeholder: 'यहाँ लिखना शुरू करें…',
    saved: 'मसौदा इस डिवाइस पर सहेजा गया', storageError: 'मसौदा इस डिवाइस पर सहेजा नहीं जा सका।',
    noTopics: 'इस खोज से कोई विषय नहीं मिला।', choose: 'लेखन शुरू करने के लिए विषय चुनें।',
    formalSample: '२४ पार्क रोड, जयपुर\n१४ दिसंबर २०२६\nसेवा में,\nप्रधानाचार्य, ग्रीन वैली विद्यालय\n\nविषय: बीमारी के कारण छुट्टी का आवेदन\n\nमहोदय/महोदया,\nअस्वस्थ होने के कारण मैं १४ और १५ दिसंबर को विद्यालय नहीं आ सकूँगा। कृपया इन दो दिनों का अवकाश दें। लौटने पर मैं छूटा हुआ कार्य पूरा करूँगा।\n\nधन्यवाद।\nआपका आज्ञाकारी विद्यार्थी,\nआरव, कक्षा ८',
    personalSample: '२४ पार्क रोड, जयपुर\n१४ दिसंबर २०२६\n\nप्रिय रिया,\nपरीक्षा की तैयारी में मेरी मदद करने के लिए धन्यवाद। तुम्हारे अभ्यास प्रश्नों से मुझे विषय समझ आया। उम्मीद है कि हम जल्द फिर साथ पढ़ेंगे।\n\nस्नेह सहित,\nआरव',
  },
};

export function WritingPractice({ userId }: { userId: string }) {
  const [language, setLanguage] = useState<WritingLanguage>('en');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(writingTopics[0].id);
  const labels = copy[language];
  const search = query.trim().toLocaleLowerCase();
  const available = writingTopics.filter(topic => (!category || topic.category === category) &&
    Object.values(topic.title).some(title => title.toLocaleLowerCase().includes(search)));
  const topic = available.find(item => item.id === selected) ?? available[0];
  const guide = writingGuides[language];
  const personal = topic?.category === 'personal';

  return <section className="writing-page" lang={language}>
    <header className="writing-hero">
      <div><h1>{labels.title}</h1><p>{labels.intro}</p></div>
      <div className="writing-art" aria-hidden="true">
        <Star className="writing-star" size={22} fill="currentColor"/>
        <span className="writing-envelope"><Mail size={48} strokeWidth={1.6}/><i/><i/></span>
        <span className="writing-feather"><Feather size={26}/></span>
        <Sparkles className="writing-spark" size={24}/>
      </div>
    </header>
    <div className="writing-controls">
      <div className="segments" role="group" aria-label={labels.language}>
        <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English</button>
        <button type="button" lang="hi" aria-pressed={language === 'hi'} onClick={() => setLanguage('hi')}>हिन्दी</button>
      </div>
      <label>{labels.category}<select value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">{labels.all}</option>
        {Object.entries(writingCategories).map(([key, names]) =>
          <option key={key} value={key}>{names[language === 'en' ? 0 : 1]}</option>
        )}
      </select></label>
      <label>{labels.search}<span className="writing-search"><Search size={17} aria-hidden="true"/>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}/>
      </span></label>
    </div>
    {topic ? <>
      <label className="writing-topic-picker">{labels.choose}<select value={topic.id} onChange={event => setSelected(event.target.value)}>
        {available.map(item => <option key={item.id} value={item.id}>{item.title[language]}</option>)}
      </select></label>
      <article className="writing-workspace">
        <h2>{topic.title[language]}</h2><p>{topic.task[language]}</p>
        <div className="writing-resources">
          <section><h3><BookOpen size={18} aria-hidden="true"/>{labels.format}</h3>
            <ol>{guide[personal ? 'personal' : 'formal'].map(step => <li key={step}>{step}</li>)}</ol>
          </section>
          <section><h3><Sparkles size={18} aria-hidden="true"/>{labels.tips}</h3>
            <ul>{guide.tips.map(tip => <li key={tip}>{tip}</li>)}</ul>
          </section>
        </div>
        <div className="writing-opening"><h3>{labels.opening}</h3><p>{writingOpenings[topic.id][language === 'en' ? 0 : 1]}</p></div>
        <details className="writing-example"><summary>{labels.example}</summary>
          <p>{personal ? labels.personalSample : labels.formalSample}</p>
        </details>
        <WritingDraft key={`${userId}:${language}:${topic.id}`} storageKey={`brahmastra-writing:${userId}:${language}:${topic.id}`} labels={labels}/>
      </article>
    </> : <p role="status">{labels.noTopics}</p>}
  </section>;
}

function WritingDraft({ storageKey, labels }: { storageKey: string; labels: typeof copy[WritingLanguage] }) {
  const [draft, setDraft] = useState(() => {
    try { return localStorage.getItem(storageKey) ?? ''; }
    catch { return ''; }
  });
  const [saveError, setSaveError] = useState(false);
  return <label className="writing-draft">
    <span><PencilLine size={18} aria-hidden="true"/>{labels.draft}</span>
    <textarea rows={10} value={draft} placeholder={labels.placeholder} onChange={event => {
      const value = event.target.value;
      setDraft(value);
      try { localStorage.setItem(storageKey, value); setSaveError(false); }
      catch { setSaveError(true); }
    }}/>
    <small role="status">{saveError ? labels.storageError : draft ? labels.saved : ''}</small>
  </label>;
}
