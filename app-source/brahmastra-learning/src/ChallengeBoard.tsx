import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock3, Crown, Medal, RefreshCw, Sparkles, Star, Trophy, Zap } from 'lucide-react';
import { studyRpc } from './study';
import { message } from './ui';
import './challenge-board.css';

export type ChallengeTiming = { startedAt: string; finishedAt: string | null };
type Challenge = 'current_affairs' | 'daily_quiz';
type Entry = { position: number; name: string; score: number; total: number; seconds: number; mine: boolean };
type Board = { day: string; opted: boolean; entries: Entry[]; my_entry: Entry | null };

function duration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function ChallengeClock({ timing, completed = false, hindi = false }: { timing?: ChallengeTiming | null; completed?: boolean; hindi?: boolean }) {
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

export function ChallengeBoard({ kind, refreshKey, onSettings, hindi = false }: { kind: Challenge; refreshKey: number; onSettings: () => void; hindi?: boolean }) {
  const [data, setData] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    studyRpc<Board>('get_challenge_leaderboard', { challenge: kind })
      .then(value => { if (live) setData(value); })
      .catch(failure => { if (live) setError(message(failure)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [kind, refreshKey, version]);
  const top = data?.entries.slice(0, 3) ?? [];
  const rest = data?.entries.slice(3) ?? [];
  const title = kind === 'current_affairs' ? (hindi ? 'आज के न्यूज़ चैंपियन' : 'News champions') : 'Daily Quiz champions';
  return <section id={kind + '-leaderboard'} className="challenge-board" data-challenge={kind} aria-label={title}>
    <header className="challenge-banner"><div>
      <span className="challenge-kicker"><Sparkles size={15}/> {hindi ? 'आज की लीडरबोर्ड' : 'DAILY LEADERBOARD'}</span>
      <h2>{title}</h2><p>{hindi ? 'पहले सबसे ज़्यादा सही जवाब, फिर सबसे कम समय।' : 'Most correct answers first. Fastest time breaks ties.'}</p>
      <span className="challenge-date"><Star size={14} fill="currentColor"/> {data?.day ?? (hindi ? 'आज' : 'Today')} · IST</span>
    </div><TrophyBuddy/></header>
    <div className="challenge-board-body">
      <div className="challenge-rules"><span><CheckCircle2 size={17}/>{hindi ? '10 सवाल पूरे करें' : 'Complete all 10'}</span><span><Zap size={17}/>{hindi ? 'एक प्रयास' : 'One attempt'}</span><span><Clock3 size={17}/>{hindi ? 'रोज़ नई रैंक' : 'Resets daily'}</span><button type="button" className="challenge-refresh" aria-label={hindi ? 'रैंक अपडेट करें' : 'Refresh leaderboard'} disabled={loading} onClick={() => setVersion(v => v + 1)}><RefreshCw size={17}/></button></div>
      {error && <p role="alert" className="inline-error">{error}</p>}
      {loading && !data && <p role="status">{hindi ? 'रैंक लोड हो रही है…' : 'Loading ranks…'}</p>}
      {data && !data.opted && <button className="button outline challenge-join" onClick={onSettings}>{hindi ? 'प्रोफ़ाइल से जुड़ें' : 'Join leaderboard from Profile'} <ArrowRight size={17}/></button>}
      {data?.opted && <div className="challenge-own-rank"><Medal size={24}/><div><strong>{hindi ? 'आपकी रैंक' : 'Your rank'} {data.my_entry ? '#' + data.my_entry.position : '—'}</strong><small>{data.my_entry ? data.my_entry.score + '/' + data.my_entry.total + ' · ' + duration(data.my_entry.seconds) : (hindi ? 'चुनौती पूरी करने पर रैंक मिलेगी।' : 'Finish today’s challenge to earn a rank.')}</small></div></div>}
      {data && top.length > 0 && <><div className="challenge-podium" aria-label={hindi ? 'शीर्ष खिलाड़ी' : 'Top learners'}>{top.map((entry, i) => <article key={i} className={'challenge-winner place-' + (i + 1) + (entry.mine ? ' mine' : '')}>
        <span className="challenge-place">{entry.position === 1 ? <Crown size={18}/> : <Medal size={18}/>} #{entry.position}</span>
        <span className="challenge-avatar" aria-hidden="true">{entry.name.trim().charAt(0).toLocaleUpperCase() || '★'}</span>
        <strong>{entry.name}{entry.mine ? (hindi ? ' · आप' : ' · You') : ''}</strong><b>{entry.score}/{entry.total}</b><small><Clock3 size={13}/>{duration(entry.seconds)}</small>
      </article>)}</div>
      {rest.length > 0 && <div className="challenge-rows">{rest.map((entry, i) => <div key={i} className={entry.mine ? 'mine' : ''}><strong>#{entry.position}</strong><span className="challenge-list-name">{entry.name}{entry.mine ? (hindi ? ' · आप' : ' · You') : ''}</span><b>{entry.score}/{entry.total}</b><span className="challenge-list-time"><Clock3 size={14}/>{duration(entry.seconds)}</span></div>)}</div>}</>}
      {data && !top.length && <div className="challenge-empty"><Trophy size={36}/><strong>{hindi ? 'पहले चैंपियन बनें!' : 'Be the first champion!'}</strong><p>{hindi ? 'अभी किसी ने समय के साथ चुनौती पूरी नहीं की है।' : 'No timed finishes yet. Complete the challenge to claim your spot.'}</p></div>}
      <p className="challenge-footer">{hindi ? 'समय सवाल खोलने से लेकर अंतिम जवाब तक गिना जाता है। बराबर स्कोर और समय पर समान रैंक।' : 'Time runs from first opening to final submission, including breaks. Equal scores and times share a rank.'}</p>
    </div>
  </section>;
}
