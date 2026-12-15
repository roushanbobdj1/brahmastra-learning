import {useRankingLive} from './liveSync';
import { useUiLanguage } from './learnerLanguage';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Clock3, Crown, Medal, Newspaper, RefreshCw, Sparkles, Star, Trophy } from 'lucide-react';
import { studyRpc } from './study';
import { message } from './ui';
import './challenge-board.css';

export type ChallengeTiming = { startedAt: string; finishedAt: string | null };
type Challenge = 'current_affairs' | 'daily_quiz';
type Entry = { position: number; name: string; score: number; total: number; seconds: number; mine: boolean };
type Board = { day: string; opted: boolean; top: Entry[]; entries: Entry[]; total_count: number; my_entry: Entry | null; my_row: number | null };
const pageSize = 25;

function duration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function ChallengeClock({ timing, completed = false, hindi: existingHindi = false }: { timing?: ChallengeTiming | null; completed?: boolean; hindi?: boolean }) {
  const displayLanguage=useUiLanguage();
  const hindi=displayLanguage==='both'?existingHindi:displayLanguage==='hi';
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!timing || timing.finishedAt || completed) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [timing?.startedAt, timing?.finishedAt, completed]);
  if (!timing) return <p className="challenge-practice-note">{hindi ? 'इस पुराने प्रयास का समय रिकॉर्ड नहीं हुआ है।' : 'This attempt has no recorded time for the leaderboard.'}</p>;
  if (completed && !timing.finishedAt) return null;
  const end = timing.finishedAt ? Date.parse(timing.finishedAt) : now;
  return <span className="challenge-clock" aria-label={hindi ? 'चुनौती का समय' : 'Challenge elapsed time'}><Clock3 size={17}/><strong>{duration(Math.ceil((end - Date.parse(timing.startedAt)) / 1000))}</strong><small>{timing.finishedAt ? (hindi ? 'पूरा' : 'Finished') : (hindi ? 'समय' : 'Elapsed')}</small></span>;
}

function TrophyBuddy() {
  return <svg className="challenge-mascot" viewBox="0 0 150 126" aria-hidden="true">
    <ellipse cx="75" cy="117" rx="42" ry="6" fill="#42256a" opacity=".13"/>
    <path d="M42 26H19v14q0 24 30 26M108 26h23v14q0 24-30 26" fill="none" stroke="#50316b" strokeWidth="6" strokeLinecap="round"/>
    <path d="M42 18h66v34q0 34-33 39Q42 86 42 52Z" fill="#ffd36b" stroke="#50316b" strokeWidth="5" strokeLinejoin="round"/>
    <path d="M75 90v13M55 110h40" stroke="#50316b" strokeWidth="7" strokeLinecap="round"/>
    <circle cx="60" cy="48" r="4.5" fill="#50316b"/><circle cx="90" cy="48" r="4.5" fill="#50316b"/>
    <path d="M67 57q8 9 16 0" fill="none" stroke="#50316b" strokeWidth="3.5" strokeLinecap="round"/>
    <circle cx="53" cy="57" r="5" fill="#fa9b91"/><circle cx="97" cy="57" r="5" fill="#fa9b91"/>
    <path d="M122 6l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM19 76l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#c3a8ff" stroke="#50316b" strokeWidth="1.8"/>
  </svg>;
}

function RankCard({ entry, slot, hindi }: { entry?: Entry; slot: number; hindi: boolean }) {
  return <article className={'challenge-winner place-' + slot + (entry?.mine ? ' mine' : '') + (!entry ? ' empty-slot' : '')} aria-label={entry ? '#' + entry.position + ' ' + entry.name : (hindi ? 'खाली स्थान ' : 'Open podium spot ') + slot}>
    <span className="challenge-place">{slot === 1 ? <Crown size={19}/> : <Medal size={18}/>} #{entry?.position ?? slot}</span>
    <span className="winner-avatar challenge-avatar" aria-hidden="true">{entry ? entry.name.trim().charAt(0).toLocaleUpperCase() || '★' : <Star size={21}/>}</span>
    <strong>{entry ? entry.name : (hindi ? 'खाली स्थान' : 'Open spot')}</strong>
    {entry?.mine && <span className="challenge-you">{hindi ? 'आप' : 'YOU'}</span>}
    <b>{entry ? entry.score + '/' + entry.total : '—'}</b>
    <small>{entry ? <><Clock3 size={13}/>{duration(entry.seconds)}</> : (hindi ? 'अभी कोई नहीं' : 'Awaiting a finish')}</small>
  </article>;
}

export function ChallengeBoard({ kind, refreshKey, onSettings, hindi: existingHindi = false }: { kind: Challenge; refreshKey: number; onSettings: () => void; hindi?: boolean }) {
  const rankingVersion=useRankingLive();
  const displayLanguage=useUiLanguage();
  const hindi=displayLanguage==='both'?existingHindi:displayLanguage==='hi';
  const [data, setData] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    studyRpc<Board>('get_challenge_leaderboard_page', { challenge: kind, page_offset: expanded ? page * pageSize : 0, page_size: expanded ? pageSize : 0 })
      .then(value => {
        if (!live) return;
        setData(value);
        if (expanded && page > 0 && page * pageSize >= value.total_count) setPage(0);
      })
      .catch(failure => { if (live) setError(message(failure)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [kind, refreshKey, version, expanded, page,rankingVersion]);
  useEffect(() => {
    const refresh = () => { if (!document.hidden && navigator.onLine) setVersion(v => v + 1); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('online', refresh); };
  }, []);
  const top = data?.top ?? [];
  const total = data?.total_count ?? 0;
  const mine = data?.my_entry;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const title = kind === 'current_affairs' ? (hindi ? 'आज के न्यूज़ चैंपियन' : 'Current Affairs champions') : (hindi?'दैनिक क्विज़ चैंपियन':'Daily Quiz champions');
  const listId = kind + '-full-rankings';
  const toggle = () => { setExpanded(v => !v); setPage(0); };
  function findMe() {
    if (!data?.my_row) return;
    setPage(Math.floor((data.my_row - 1) / pageSize));
    setExpanded(true);
  }
  return <section className="challenge-board" data-challenge={kind} aria-label={title}>
    <header className="challenge-banner"><div>
      <span className="challenge-kicker">{kind === 'current_affairs' ? <Newspaper size={15}/> : <Sparkles size={15}/>} {hindi ? (kind==='daily_quiz'?'दैनिक क्विज़ रैंकिंग':'दैनिक न्यूज़ रैंकिंग') : 'DAILY CHAMPIONS'}</span>
      <h2>{title}</h2>
      <p>{hindi ? 'सही जवाब पहले, फिर सबसे कम समय।' : 'Most correct answers first. Fastest time breaks ties.'}</p>
      <span className="challenge-date"><Star size={14} fill="currentColor"/> {data?.day ?? (hindi ? 'आज' : 'Today')} · IST</span>
    </div><TrophyBuddy/></header>
    <div className="challenge-board-body">
      <div className="challenge-summary"><span>{data ? (hindi ? total + ' प्रतिभागी' : total + ' ranked learner' + (total === 1 ? '' : 's')) : (hindi ? 'रैंकिंग' : 'Today’s rankings')}</span><button type="button" className="challenge-refresh" aria-label={hindi ? 'रैंक अपडेट करें' : 'Refresh rankings'} disabled={loading} onClick={() => setVersion(v => v + 1)}><RefreshCw size={17}/></button></div>
      {error && <p role="alert" className="inline-error">{error}</p>}
      {loading && !data && <p role="status">{hindi ? 'रैंक लोड हो रही है…' : 'Loading ranks…'}</p>}
      {data && <div className="challenge-podium" aria-label={hindi ? 'शीर्ष तीन खिलाड़ी' : 'Top three learners'}>
        {[1,2,3].map(slot => <RankCard key={slot} slot={slot} entry={top[slot-1]} hindi={hindi}/>)}
      </div>}
      {data && !data.opted && <button className="button outline challenge-join" onClick={onSettings}>{hindi ? 'प्रोफ़ाइल से जुड़ें' : 'Join from Profile'} <ArrowRight size={17}/></button>}
      {data?.opted && <div className={'challenge-own-rank' + (mine ? ' ranked' : '')}>
        <span className="challenge-own-badge">{mine ? '#' + mine.position : <Medal size={23}/>}</span>
        <div><strong>{hindi ? 'आपकी रैंक' : 'Your rank'}</strong><small>{mine ? mine.name + (hindi ? ' · आप' : ' · You') : (hindi ? '10 सवाल पूरे करें और रैंक पाएं।' : 'Complete all 10 questions to earn a rank.')}</small></div>
        {mine && <div className="challenge-own-score"><b>{mine.score}/{mine.total}</b><small><Clock3 size={13}/> {duration(mine.seconds)}</small></div>}
        {mine && data.my_row && data.my_row > 3 && <button type="button" className="challenge-find-me" onClick={findMe}>{hindi ? 'मेरी जगह' : 'Find me'}</button>}
      </div>}
      {data && total === 0 && <p className="challenge-empty-note">{hindi ? 'पहले चैंपियन बनें! अभी कोई रैंक नहीं है।' : 'Be the first champion! No timed finishes yet.'}</p>}
      {data && <button type="button" className="challenge-view-more" aria-expanded={expanded} aria-controls={listId} onClick={toggle}>
        {expanded ? (hindi ? 'कम दिखाएँ' : 'View Less') : (hindi ? 'सभी रैंक देखें' : 'View More Rankings')}{expanded ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}
      </button>}
      {expanded && <div id={listId} className="challenge-full-list" aria-busy={loading}>
        <div className="challenge-list-heading"><strong>{hindi ? 'सभी खिलाड़ी' : 'All rankings'}</strong>{data && total > 0 && <small>{page * pageSize + 1}–{Math.min((page + 1) * pageSize,total)} / {total}</small>}</div>
        {loading ? <p role="status">{hindi ? 'लोड हो रहा है…' : 'Loading rankings…'}</p> : !error && data?.entries.length ? <div className="challenge-rows">
          {data.entries.map((entry,i) => <div key={page * pageSize + i} className={entry.mine ? 'mine' : ''} aria-current={entry.mine ? 'true' : undefined}>
            <strong>#{entry.position}</strong><span className="challenge-list-name">{entry.name}{entry.mine && <span className="challenge-you">{hindi ? 'आप' : 'YOU'}</span>}</span><b>{entry.score}/{entry.total}</b><span className="challenge-list-time"><Clock3 size={14}/>{duration(entry.seconds)}</span>
          </div>)}
        </div> : !error && <p>{hindi ? 'अभी कोई रैंक नहीं है।' : 'No ranked learners yet.'}</p>}
        {pages > 1 && <nav className="challenge-pagination" aria-label={hindi ? 'रैंक के पृष्ठ' : 'Ranking pages'}><button type="button" className="button outline compact" disabled={loading || page===0} onClick={()=>setPage(p=>p-1)}><ArrowLeft size={16}/>{hindi ? 'पिछला' : 'Previous'}</button><small>{page+1} / {pages}</small><button type="button" className="button outline compact" disabled={loading || page+1>=pages} onClick={()=>setPage(p=>p+1)}>{hindi ? 'अगला' : 'Next'}<ArrowRight size={16}/></button></nav>}
      </div>}
      <p className="challenge-footer">{hindi ? (kind==='daily_quiz'?'यह सिर्फ़ आज की दैनिक क्विज़ की रैंकिंग है। बराबर स्कोर और समय पर समान रैंक।':'यह सिर्फ़ आज की न्यूज़ चुनौती की रैंकिंग है। बराबर स्कोर और समय पर समान रैंक।') : kind === 'daily_quiz' ? 'Only today’s Daily Quiz counts. Equal scores and times share a rank.' : 'Only today’s Current Affairs challenge counts. Equal scores and times share a rank.'}</p>
    </div>
  </section>;
}
