import { useEffect, useRef, useState } from 'react';
import { playSpeech } from './speech';
import { ArrowLeft, Volume2 } from 'lucide-react';

export function SpeakButton({ text, lang = 'en', label = 'Listen', onComplete, rate, mode = 'mixed' }: {
  text:string; lang?:string; label?:string; onComplete?:() => void; rate?:number; mode?: 'mixed' | 'quiz';
}) {
  const [state,setState] = useState<'idle' | 'loading' | 'starting' | 'playing'>('idle');
  const [error,setError] = useState('');
  const cancel = useRef<(() => void) | undefined>(undefined);
  useEffect(() => { setError(''); return () => cancel.current?.(); },[text,lang,rate,mode]);
  function speak() {
    if (state !== 'idle') { cancel.current?.(); return; }
    setError(''); setState('loading');
    cancel.current = playSpeech(text,lang,{
      loading: () => setState('loading'), starting: () => setState('starting'),
      start: () => setState('playing'),
      stop: () => setState('idle'), end: onComplete,
      error: value => { setState('idle'); setError(value); },
    },rate,mode);
  }
  return <span className="speech-control"><button className="button outline compact speak-button" type="button"
    disabled={!text.trim()} aria-pressed={state !== 'idle'} aria-label={state !== 'idle' ? `Stop ${label}` : label} onClick={speak}>
    <Volume2 size={17}/><span>{state === 'playing' ? 'Stop' : state === 'loading' ? 'Voice loading…' : state === 'starting' ? 'Starting…' : label}</span>
  </button>{error && <small role="alert" className="inline-error">{error} <button type="button" className="text-button" onClick={speak}>Try again</button></small>}</span>;
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <button className="text-button back-button" onClick={onClick}><ArrowLeft size={17} /> {label}</button>;
}

export function CurrentAffairsSource({ source, eventDate, verifiedAt }: { source?: string; eventDate?: string; verifiedAt?: string }) {
  if (!source?.startsWith('https://')) return null;
  return <p className="current-source"><a href={source} target="_blank" rel="noreferrer">Read the source</a>
    {eventDate && <> · Event {eventDate}</>}{verifiedAt && <> · Verified {verifiedAt}</>}</p>;
}
