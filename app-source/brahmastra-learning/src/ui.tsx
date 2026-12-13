import { useEffect, useRef, useState } from 'react';
import { playSpeech } from './speech';
import { ArrowLeft, Volume2 } from 'lucide-react';

export function SpeakButton({ text, lang = 'en', label = 'Listen', onComplete, rate }: {
  text:string; lang?:string; label?:string; onComplete?:() => void; rate?:number;
}) {
  const [playing,setPlaying] = useState(false);
  const [error,setError] = useState('');
  const cancel = useRef<(() => void) | undefined>(undefined);
  useEffect(() => { setError(''); return () => cancel.current?.(); },[text,lang]);
  function speak() {
    if (playing) { cancel.current?.(); return; }
    setError(''); setPlaying(true);
    cancel.current = playSpeech(text,lang,{
      stop: () => setPlaying(false), end: onComplete,
      error: value => { setPlaying(false); setError(value); },
    },rate);
  }
  return <span className="speech-control"><button className="button outline compact speak-button" type="button"
    disabled={!text.trim()} aria-pressed={playing} aria-label={playing ? `Stop ${label}` : label} onClick={speak}>
    <Volume2 size={17}/><span>{playing ? 'Stop' : label}</span>
  </button>{error && <small role="alert" className="inline-error">{error}</small>}</span>;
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
