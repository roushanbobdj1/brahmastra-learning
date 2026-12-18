import {useRankingLive} from './liveSync';
import { UiText, useUiText } from './learnerLanguage';
import { useEffect, useState } from 'react';
import { Crown, Flame, Medal, Sparkles, Star, Trophy } from 'lucide-react';
import { studyRpc } from './study';
import { message } from './ui';

type RankEntry = { position: number; name: string; overall: number; weekly: number; streak: number; mine: boolean };
export function Leaderboard({ opted, settings, levelPath=false }: { opted: boolean; settings: () => void;levelPath?:boolean }) {
  const t=useUiText();
  const rankingVersion=useRankingLive();
  const [weeklyScores,setWeeklyScores]=useState<{week:string;entries:{name:string;position:number;score:number;mine:boolean}[];my_rank:number|null}|null>(null);
  const [scoreError,setScoreError]=useState('');
  const [showScores,setShowScores]=useState(false);
  useEffect(()=>{if(!levelPath||!showScores)return;let live=true;setWeeklyScores(null);setScoreError('');studyRpc<NonNullable<typeof weeklyScores>>('level_weekly_scoreboard').then(x=>{if(live)setWeeklyScores(x);}).catch(e=>{if(live)setScoreError(message(e));});return()=>{live=false;};},[levelPath,showScores,rankingVersion]);
  const [category, setCategory] = useState<'weekly' | 'overall' | 'streak'>('weekly');
  const [data, setData] = useState<{ entries: RankEntry[]; my_rank: number | null } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setData(null); setError('');
    studyRpc<NonNullable<typeof data>>(levelPath?'level_study_leaderboard':'study_leaderboard', { category })
      .then(value => { if (live) setData(value); })
      .catch(failure => { if (live) setError(message(failure)); });
    return () => { live = false; };
  }, [category,rankingVersion,levelPath]);
  const hours = (value: number) => levelPath?value+' '+t('levels'):(value / 3600).toFixed(2) + ' h';
  const top = data?.entries.slice(0, 3) ?? [];
  const rest = data?.entries.slice(3) ?? [];
  const score = (entry: RankEntry) => category === 'streak' ? entry.streak + ' '+t('days') : hours(entry[category]);
  return <div className="journey-page leaderboard-page">
    <header className="leaderboard-hero">
      <div><span className="eyebrow"><Sparkles size={16} /> <UiText text={"Learn together"}/></span><h1><UiText text={"Study leaderboard"}/></h1>
        <p><UiText text={"See how the community studies each week."}/></p></div>
      <div className="leaderboard-hero-art" aria-hidden="true"><Star className="leaderboard-star" size={28} fill="currentColor" />
        <span className="leaderboard-trophy"><Trophy size={70} /><span className="leaderboard-smile" /></span><Sparkles size={30} /></div>
    </header>
    {levelPath&&<div className="segments"><button aria-pressed={!showScores} onClick={()=>setShowScores(false)}>{t('Level rankings')}</button><button aria-pressed={showScores} onClick={()=>setShowScores(true)}>{t('Weekly test scores')}</button></div>}
    {showScores&&levelPath?<section className="panel"><h2>{t('Weekly test ranking')}</h2>{scoreError&&<p role="alert">{scoreError}</p>}{!weeklyScores&&!scoreError&&<p>{t('Loading scores…')}</p>}{weeklyScores&&<><p>{t('Week of')} {weeklyScores.week} · {opted?(weeklyScores.my_rank?t('Your rank')+' #'+weeklyScores.my_rank:t('Not ranked yet')):t('Opt in from your Profile to join.')}</p>{weeklyScores.entries.map((e,i)=><div className="leaderboard-trail" key={i}><p>#{e.position} · {e.name}{e.mine?' ('+t('You')+')':''} · {e.score}/30</p></div>)}{!weeklyScores.entries.length&&<p>{t('No completed tests yet this week.')}</p>}</>}</section>:<>
    <div className="segments" role="group" aria-label={t("Leaderboard category")}>
      <button aria-pressed={category === 'weekly'} onClick={() => setCategory('weekly')}><UiText text={"This week"}/></button>
      <button aria-pressed={category === 'overall'} onClick={() => setCategory('overall')}><UiText text={"All time"}/></button>
      <button aria-pressed={category === 'streak'} onClick={() => setCategory('streak')}><UiText text={"Streaks"}/></button>
    </div>
    {opted ? <div className="leaderboard-my-rank"><Medal size={23} /><span><UiText text={"Your rank"}/></span><strong>{<UiText text={data?.my_rank ? '#' + data.my_rank : 'Unranked'}/>}</strong></div>
      : <button className="button outline leaderboard-join" onClick={settings}><UiText text={"Join from Profile"}/></button>}
    {error && <p className="inline-error" role="alert">{error}</p>}
    {!data && !error && <p role="status"><UiText text={"Loading ranks…"}/></p>}
    {data && (data.entries.length ? <>
      <section className="leaderboard-podium" aria-label={t("Top learners")}>
        {top.map((entry, index) => <article className={`leaderboard-winner rank-${entry.position}`} key={`${entry.position}-${index}`}>
          <span className="winner-place">{entry.position === 1 ? <Crown size={23} /> : entry.position === 2 ? <Star size={22} /> : <Flame size={22} />} #{entry.position}</span>
          <span className="winner-avatar" aria-hidden="true">{entry.name.trim().charAt(0).toLocaleUpperCase() || '★'}</span>
          <strong>{entry.name}{entry.mine && <small> <UiText text={"· You"}/></small>}</strong><b>{score(entry)}</b>
          <small>{hours(entry.weekly)} {t('this week')} · {hours(entry.overall)} {t('overall')}</small>
        </article>)}
      </section>
      {rest.length > 0 && <section className="leaderboard-trail" aria-label={t("More learners")}>
        {rest.map((entry, index) => <div className={entry.mine ? 'mine' : ''} key={`${entry.position}-${index}`}>
          <span className="trail-place">#{entry.position}</span><span className="trail-avatar" aria-hidden="true">{entry.name.trim().charAt(0).toLocaleUpperCase() || '★'}</span>
          <span className="trail-name"><strong>{entry.name}{entry.mine && ' · '+t('You')}</strong><small>{hours(entry.weekly)} {t('this week')} · {hours(entry.overall)} {t('overall')}</small></span>
          <b>{score(entry)}</b>
        </div>)}
      </section>}
    </> : <div className="leaderboard-empty"><Trophy size={44} /><p><UiText text={"No learners have qualified for this board yet."}/></p></div>)}
  </>}
  </div>;
}
