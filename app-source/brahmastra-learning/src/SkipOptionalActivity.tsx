import { UiText } from './learnerLanguage';
import { useEffect, useState } from 'react';
import { studyRpc } from './study';
import { message } from './ui';

type Activity = 'daily_quiz' | 'weekly_test' | 'daily_words' | 'daily_knowledge';
type SkipStatus = { available: boolean; skipped: boolean };

export function SkipOptionalActivity({ activity, edition }: { activity: Activity; edition?: string }) {
  const [status, setStatus] = useState<SkipStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setError('');
    studyRpc<SkipStatus>('study_optional_activity', { activity_key: activity, edition_day: edition ?? null })
      .then(value => { if (current) setStatus(value); })
      .catch(failure => { if (current) setError(message(failure)); });
    return () => { current = false; };
  }, [activity, edition, attempt]);

  async function toggle() {
    if (!status || busy) return;
    setBusy(true);
    setError('');
    try {
      setStatus(await studyRpc<SkipStatus>('study_optional_activity', {
        activity_key: activity, edition_day: edition ?? null, skipped: !status.skipped,
      }));
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  if (!status?.available && !error) return null;
  return <div className="device-actions">
    {status?.available && <button className="button outline compact" type="button" disabled={busy} onClick={() => void toggle()}>
      {<UiText text={status.skipped ? 'Undo skip' : 'Skip optional activity'}/>}
    </button>}
    {status?.skipped && <small role="status"><UiText text={"Marked as skipped. You can still complete this activity."}/></small>}
    {error && <><small role="alert" className="inline-error">{error}</small>
      <button className="text-button" onClick={() => setAttempt(value => value + 1)}><UiText text={"Refresh skip status"}/></button></>}
  </div>;
}
