import { ArrowLeft, Volume2 } from 'lucide-react';

export function SpeakButton({ text, lang = 'en' }: { text: string; lang?: string }) {
  function speak() {
    if (!('speechSynthesis' in window) || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const locale = lang.startsWith('hi') ? 'hi-IN' : 'en-IN';
    utterance.lang = locale;
    utterance.rate = 0.86;
    const voices = window.speechSynthesis.getVoices();
    utterance.voice = voices.find(voice => voice.lang.toLowerCase() === locale.toLowerCase())
      ?? voices.find(voice => voice.lang.toLowerCase().startsWith(locale.slice(0, 2)))
      ?? null;
    window.speechSynthesis.speak(utterance);
  }
  return <button className="button outline compact speak-button" type="button" aria-label="Listen" title="Listen in Indian voice" onClick={speak}>
    <Volume2 size={17} /><span>Listen</span>
  </button>;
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
