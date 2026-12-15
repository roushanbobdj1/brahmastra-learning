import { ArrowLeft } from 'lucide-react';

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <button className="text-button back-button" onClick={onClick}><ArrowLeft size={17} /> {label}</button>;
}

export function CurrentAffairsSource({ source, sourceTitle, eventDate, verifiedAt, dateBasis }: { source?: string; sourceTitle?: string; eventDate?: string; verifiedAt?: string; dateBasis?: string }) {
  if (!source?.startsWith('https://')) return null;
  return <p className="current-source"><a href={source} target="_blank" rel="noreferrer">{sourceTitle || 'Read the source'}</a>
    {eventDate && <> · {dateBasis==='publication' ? 'Published' : 'Event'} {eventDate}</>}{verifiedAt && <> · Verified {verifiedAt}</>}</p>;
}
