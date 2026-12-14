import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Bell, CalendarClock, Check, Download, Globe, UserRound, Volume2 } from 'lucide-react';
import { disableDevicePush, enableDevicePush, remoteTest, saveProfile, saveReminder, supabase, vapidKey, worker } from './api';
import type { Profile, Reminder } from './types';
import { message } from './ui';
import { SpeakButton } from './ui';
import { chooseVoice, preferredVoice, savedVoice } from './speech';

const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Settings({ userId, email, profile, reminder, refresh, notify, install, installed, account, placement }: {
  userId: string | null; email?: string; profile: Profile; reminder: Reminder; refresh: () => Promise<void>;
  notify: (message: string) => void; install: () => void; installed: boolean; account: () => void; placement: () => void;
}) {
  const [draft, setDraft] = useState(profile);
  const [schedule, setSchedule] = useState({ ...reminder, local_time: reminder.local_time.slice(0, 5) });
  const [profileSaving, setProfileSaving] = useState(false);
  const [reminderSaving, setReminderSaving] = useState(false);
  const [deviceWorking, setDeviceWorking] = useState(false);
  const [permission, setPermission] = useState(() => 'Notification' in window ? Notification.permission : 'unsupported');
  const [subscribed, setSubscribed] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [reminderError, setReminderError] = useState('');
  const [deviceError, setDeviceError] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoices, setSelectedVoices] = useState(() => ({ en: savedVoice('en'), hi: savedVoice('hi') }));
  const defaultZones = ['Asia/Kolkata', 'UTC', 'Asia/Kathmandu', 'Asia/Dubai', 'Europe/London', 'America/New_York'];
  const zones = [...new Set([draft.timezone, schedule.timezone, ...defaultZones, ...(Intl.supportedValuesOf?.('timeZone') || [])])];
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const refreshVoices = () => setVoices(window.speechSynthesis.getVoices());
    refreshVoices();
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
  }, []);
  function updateVoice(language: 'en' | 'hi', uri: string) {
    chooseVoice(language, uri);
    setSelectedVoices(previous => ({ ...previous, [language]: uri }));
  }
  useEffect(() => {
    let live = true;
    navigator.serviceWorker?.getRegistration().then(async (registration) => {
      const subscription = await registration?.pushManager?.getSubscription();
      if (!live || !subscription || !supabase || !userId) return;
      const { data } = await supabase.from('push_subscriptions').select('endpoint').eq('endpoint', subscription.endpoint).maybeSingle();
      if (live) setSubscribed(Boolean(data));
    }).catch(() => undefined);
    return () => { live = false; };
  }, [userId]);

  async function updateProfile(event: FormEvent) {
    event.preventDefault();
    setProfileSaving(true);
    setProfileError('');
    try { await saveProfile(userId, draft); await refresh(); notify('Learning preferences saved.'); }
    catch (failure) { setProfileError(message(failure)); }
    finally { setProfileSaving(false); }
  }
  async function updateSchedule(event: FormEvent) {
    event.preventDefault();
    setReminderSaving(true);
    setReminderError('');
    try {
      if (!schedule.weekdays.length) throw new Error('Select at least one reminder day.');
      await saveReminder(userId, schedule);
      await refresh();
      notify(schedule.enabled ? 'Reminder schedule saved.' : 'Study reminder paused.');
    } catch (failure) { setReminderError(message(failure)); }
    finally { setReminderSaving(false); }
  }
  async function deviceAction(action: 'enable' | 'disable' | 'test') {
    setDeviceWorking(true);
    setDeviceError('');
    try {
      if (!('Notification' in window)) throw new Error('Notifications are unavailable here. On iPhone, try opening the Home Screen app.');
      if (action === 'disable') {
        await disableDevicePush();
        setSubscribed(false);
        notify('Cloud notifications disabled on this device.');
      } else if (action === 'enable') {
        const granted = await Notification.requestPermission();
        setPermission(Notification.permission);
        if (granted !== 'granted' || Notification.permission !== 'granted') throw new Error('Allow notifications in your device or browser settings, then try again.');
        if (userId && vapidKey) {
          await enableDevicePush();
          setSubscribed(true);
        }
        notify('Notifications enabled on this device.');
      } else {
        if (Notification.permission !== 'granted') throw new Error('Enable device notifications first.');
        if (userId && vapidKey) {
          await remoteTest();
        } else {
          const registration = await worker();
          await registration.showNotification('Brahmastra test reminder', { body: 'You’re ready for your next lesson.', tag: 'brahmastra-test' });
        }
        notify('Test reminder sent.');
      }
    } catch (failure) { setDeviceError(message(failure)); }
    finally { setDeviceWorking(false); }
  }

  return <div className="detail">
    <div className="intro"><h1>Profile & reminders</h1><p>Edit your course, study schedule, account and app installation.</p></div>

    <form className="panel settings-panel form-stack" onSubmit={updateSchedule}>
      <div className="settings-title"><span className="row-icon peach"><CalendarClock size={21} /></span><div><h2>Study reminder</h2><p>{userId && vapidKey ? 'Schedule push reminders on enabled devices.' : 'Guest schedules can remind you while the app is open.'}</p></div></div>
      <label className="toggle-line"><span>Enable study reminder</span><input type="checkbox" checked={schedule.enabled} onChange={(event) => setSchedule({ ...schedule, enabled: event.target.checked })} /></label>
      <div className="input-row">
        <label>Reminder time<input type="time" required value={schedule.local_time} onChange={(event) => setSchedule({ ...schedule, local_time: event.target.value })} /></label>
        <label>Reminder timezone<select value={schedule.timezone} onChange={(event) => setSchedule({ ...schedule, timezone: event.target.value })}>{zones.map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      <fieldset className="day-picker"><legend>Repeat on</legend><div>{weekdayNames.map((name, day) => <label key={name}>
        <input type="checkbox" checked={schedule.weekdays.includes(day)} onChange={(event) => setSchedule({
          ...schedule, weekdays: event.target.checked ? [...schedule.weekdays, day] : schedule.weekdays.filter((item) => item !== day),
        })} /><span>{name}</span>
      </label>)}</div></fieldset>
      {reminderError && <p className="inline-error" role="alert">{reminderError}</p>}
      <button className="button primary" disabled={reminderSaving}><Check size={17} />{reminderSaving ? 'Saving…' : 'Save reminder'}</button>
    </form>

    <section className="panel settings-panel form-stack">
      <div className="settings-title"><span className="row-icon mint"><Volume2 size={21} /></span><div><h2>Lesson voice</h2><p>Choose the English and Hindi voices on this device. Preview each voice before using it in lessons.</p></div></div>
      {(['en', 'hi'] as const).map(language => {
        const available = voices.filter(voice => voice.lang.toLowerCase().replace('_', '-').startsWith(language));
        const current = available.find(voice => voice.voiceURI === selectedVoices[language]);
        const automatic = preferredVoice(voices, language);
        return <div className="device-actions" key={language}>
          <label>{language === 'en' ? 'English (India)' : 'Hindi (India)'}
            <select value={current?.voiceURI || ''} onChange={event => updateVoice(language, event.target.value)}>
              <option value="">Automatic{automatic ? ` — ${automatic.name} (${automatic.lang})` : ''}</option>
              {available.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} ({voice.lang})</option>)}
            </select>
          </label>
          <SpeakButton text={language === 'en' ? 'Hello! Welcome to your English lesson.' : 'नमस्ते! आज का पाठ शुरू करें।'} lang={language} label="Test voice" />
        </div>;
      })}
      {!voices.some(voice => /^en[-_]in$/i.test(voice.lang)) && <p className="muted">An Indian English voice is not available on this device yet. Add one in your device speech or accessibility settings, then reopen the app.</p>}
    </section>

    <section className="panel settings-panel">
      <div className="settings-title"><span className="row-icon violet"><Bell size={21} /></span><div><h2>Device notifications</h2><p>{userId && vapidKey ? (subscribed ? 'Cloud push is enabled on this device.' : 'Enable this device to receive scheduled push reminders.') : 'Play a test notification on this device.'}</p></div></div>
      <div className="device-actions">
        <button className="button outline" disabled={deviceWorking || (userId && vapidKey ? subscribed : permission === 'granted')}
          onClick={() => void deviceAction('enable')}>Enable notifications</button>
        <button className="button outline" disabled={deviceWorking || permission !== 'granted' || Boolean(userId && vapidKey && !subscribed)}
          onClick={() => void deviceAction('test')}>Send test notification</button>
        {subscribed && <button className="text-button" disabled={deviceWorking} onClick={() => void deviceAction('disable')}>Disable on this device</button>}
      </div>
      {deviceError && <p className="inline-error" role="alert">{deviceError}</p>}
    </section>

    <form className="panel settings-panel form-stack" onSubmit={updateProfile}>
      <div className="settings-title"><span className="row-icon mint"><Globe size={21} /></span><div><h2>Learning preferences</h2><p>{userId ? 'Manage your course preferences and study timezone.' : 'Set your practice language and daily goal.'}</p></div></div>
      {!userId && <div className="input-row">
        <label>Learning language<select value={draft.track} onChange={(event) => setDraft({ ...draft, track: event.target.value as Profile['track'] })}><option value="en">English</option><option value="hi">हिन्दी</option></select></label>
        <label>Daily goal<select value={draft.goal} onChange={(event) => setDraft({ ...draft, goal: Number(event.target.value) })}>{[10, 15, 20].map((value) => <option key={value} value={value}>{value} minutes</option>)}</select></label>
      </div>}
      <label>Study timezone<select value={draft.timezone} onChange={(event) => setDraft({ ...draft, timezone: event.target.value })}>{zones.map((item) => <option key={item}>{item}</option>)}</select></label>
      {profileError && <p className="inline-error" role="alert">{profileError}</p>}
      <button className="button primary" disabled={profileSaving}><Check size={17} />{profileSaving ? 'Saving…' : 'Save preferences'}</button>
      {userId && <button className="button outline" type="button" onClick={placement}>Edit course, theme & privacy</button>}
    </form>

    <section className="panel settings-panel">
      <div className="settings-title"><span className="row-icon violet"><UserRound size={21} /></span><div><h2>Account</h2><p>{email || 'Guest profile on this device'}</p></div></div>
      <button className="button outline" onClick={account}>{email ? 'Manage account' : 'Sign in'}</button>
      {!installed && <button className="button outline install-setting" onClick={install}><Download size={17} /> Install app</button>}
    </section>
    <details className="panel settings-panel learner-help">
      <summary>Help with getting started</summary>
      <dl>
        <div><dt>Start at the right level</dt><dd>Open Find your starting level on Home. You can take the check or choose a level.</dd></div>
        <div><dt>Continue on another device</dt><dd>Sign in with the same email on both devices. Look in Spam if the sign-in email does not arrive.</dd></div>
        <div><dt>Receive study reminders</dt><dd>Sign in, save your reminder time, and enable notifications on each device. On iPhone, install Brahmastra from Safari’s Add to Home Screen menu first.</dd></div>
      </dl>
    </details>
  </div>;
}
