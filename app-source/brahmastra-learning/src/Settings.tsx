import { UiText, useUiText } from './learnerLanguage';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Bell, CalendarClock, Check, Download, Globe, UserRound, Volume2, VolumeX } from 'lucide-react';
import { disableDevicePush, enableDevicePush, remoteTest, saveProfile, saveReminder, supabase, vapidKey, worker } from './api';
import type { Profile, Reminder } from './types';
import { message } from './ui';
import { playSound, setSoundVolume, toggleSound } from './appSound';
import { useSoundVolume } from './useSoundVolume';

const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Settings({ userId, email, profile, reminder, refresh, notify, install, installed, account, placement, offline }: {
  userId: string | null; email?: string; profile: Profile; reminder: Reminder; refresh: () => Promise<void>;
  notify: (message: string) => void; install: () => void; installed: boolean; account: () => void; placement: () => void; offline: () => void;
}) {
  const [draft, setDraft] = useState(profile);
  const t=useUiText();
  const soundVolume = useSoundVolume();
  const [schedule, setSchedule] = useState({ ...reminder, local_time: reminder.local_time.slice(0, 5) });
  const [profileSaving, setProfileSaving] = useState(false);
  const [reminderSaving, setReminderSaving] = useState(false);
  const [deviceWorking, setDeviceWorking] = useState(false);
  const [permission, setPermission] = useState(() => 'Notification' in window ? Notification.permission : 'unsupported');
  const [subscribed, setSubscribed] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [reminderError, setReminderError] = useState('');
  const [deviceError, setDeviceError] = useState('');
  const defaultZones = ['Asia/Kolkata', 'UTC', 'Asia/Kathmandu', 'Asia/Dubai', 'Europe/London', 'America/New_York'];
  const zones = [...new Set([draft.timezone, schedule.timezone, ...defaultZones, ...(Intl.supportedValuesOf?.('timeZone') || [])])];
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
          await registration.showNotification('Brahmastra test reminder', { body: 'You’re ready for today’s practice.', tag: 'brahmastra-test' });
        }
        notify('Test reminder sent.');
      }
    } catch (failure) { setDeviceError(message(failure)); }
    finally { setDeviceWorking(false); }
  }

  return <div className="detail">
    <div className="intro"><h1><UiText text={"Profile & reminders"}/></h1><p><UiText text={"Edit your learning preferences, study schedule and account."}/></p></div>

    <section className="panel settings-panel form-stack" data-sound="off">
      <div className="settings-title"><span className="row-icon violet">{soundVolume > 0 ? <Volume2 size={21}/> : <VolumeX size={21}/>}</span><div><h2><UiText text={"Sound effects"}/></h2><p><UiText text={"One setting for navigation, questions, games and all learning screens. Saved on this device."}/></p></div></div>
      <label className="toggle-line"><span><UiText text={"Enable sound effects"}/></span><input type="checkbox" checked={soundVolume > 0} onChange={toggleSound}/></label>
      <label><UiText text={"Sound volume ·"}/> {Math.round(soundVolume * 100)}%<input type="range" aria-label={t("Sound effects volume")} min={0} max={1} step={.05} value={soundVolume} onChange={event => setSoundVolume(Number(event.target.value))} onPointerUp={() => playSound('tap')} onKeyUp={() => playSound('tap')}/></label>
      <div className="device-actions"><button type="button" className="button outline" disabled={!soundVolume} onClick={() => playSound('correct')}><Volume2 size={17}/> <UiText text={"Test sound"}/></button></div>
      <p><UiText text={"Changes apply immediately. Voice and pronunciation audio are not affected."}/></p>
    </section>

    <form className="panel settings-panel form-stack" onSubmit={updateSchedule}>
      <div className="settings-title"><span className="row-icon peach"><CalendarClock size={21} /></span><div><h2><UiText text={"Study reminder"}/></h2><p>{<UiText text={userId && vapidKey ? 'Schedule push reminders on enabled devices.' : 'Guest schedules can remind you while the app is open.'}/>}</p></div></div>
      <label className="toggle-line"><span><UiText text={"Enable study reminder"}/></span><input type="checkbox" checked={schedule.enabled} onChange={(event) => setSchedule({ ...schedule, enabled: event.target.checked })} /></label>
      <div className="input-row">
        <label><UiText text={"Reminder time"}/><input type="time" required value={schedule.local_time} onChange={(event) => setSchedule({ ...schedule, local_time: event.target.value })} /></label>
        <label><UiText text={"Reminder timezone"}/><select value={schedule.timezone} onChange={(event) => setSchedule({ ...schedule, timezone: event.target.value })}>{zones.map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      <fieldset className="day-picker"><legend><UiText text={"Repeat on"}/></legend><div>{weekdayNames.map((name, day) => <label key={name}>
        <input type="checkbox" checked={schedule.weekdays.includes(day)} onChange={(event) => setSchedule({
          ...schedule, weekdays: event.target.checked ? [...schedule.weekdays, day] : schedule.weekdays.filter((item) => item !== day),
        })} /><span>{t(name)}</span>
      </label>)}</div></fieldset>
      {reminderError && <p className="inline-error" role="alert">{reminderError}</p>}
      <button className="button primary" disabled={reminderSaving}><Check size={17} />{<UiText text={reminderSaving ? 'Saving…' : 'Save reminder'}/>}</button>
    </form>

    <section className="panel settings-panel">
      <div className="settings-title"><span className="row-icon violet"><Bell size={21} /></span><div><h2><UiText text={"Device notifications"}/></h2><p>{<UiText text={userId && vapidKey ? (subscribed ? 'Cloud push is enabled on this device.' : 'Enable this device to receive scheduled push reminders.') : 'Play a test notification on this device.'}/>}</p></div></div>
      <div className="device-actions">
        <button className="button outline" disabled={deviceWorking || (userId && vapidKey ? subscribed : permission === 'granted')}
          onClick={() => void deviceAction('enable')}><UiText text={"Enable notifications"}/></button>
        <button className="button outline" disabled={deviceWorking || permission !== 'granted' || Boolean(userId && vapidKey && !subscribed)}
          onClick={() => void deviceAction('test')}><UiText text={"Send test notification"}/></button>
        {subscribed && <button className="text-button" disabled={deviceWorking} onClick={() => void deviceAction('disable')}><UiText text={"Disable on this device"}/></button>}
      </div>
      {deviceError && <p className="inline-error" role="alert">{deviceError}</p>}
    </section>

    <form className="panel settings-panel form-stack" onSubmit={updateProfile}>
      <div className="settings-title"><span className="row-icon mint"><Globe size={21} /></span><div><h2><UiText text={"Learning preferences"}/></h2><p><UiText text={"Manage your learning preferences and study timezone."}/></p></div></div>
      {!userId && <div className="input-row">
        <label><UiText text={"Learning language"}/><select value={draft.track} onChange={(event) => setDraft({ ...draft, track: event.target.value as Profile['track'] })}><option value="en"><UiText text={"English"}/></option><option value="hi">हिन्दी</option></select></label>
        <label><UiText text={"Daily goal"}/><select value={draft.goal} onChange={(event) => setDraft({ ...draft, goal: Number(event.target.value) })}>{[10, 15, 20].map((value) => <option key={value} value={value}>{value} <UiText text="minutes"/></option>)}</select></label>
      </div>}
      <label><UiText text={"Study timezone"}/><select value={draft.timezone} onChange={(event) => setDraft({ ...draft, timezone: event.target.value })}>{zones.map((item) => <option key={item}>{item}</option>)}</select></label>
      {profileError && <p className="inline-error" role="alert">{profileError}</p>}
      <button className="button primary" disabled={profileSaving}><Check size={17} />{<UiText text={profileSaving ? 'Saving…' : 'Save preferences'}/>}</button>
      {userId && <button className="button outline" type="button" onClick={placement}><UiText text={"Edit learning preferences, theme & privacy"}/></button>}
    </form>

    <section className="panel settings-panel">
      <div className="settings-title"><span className="row-icon violet"><UserRound size={21} /></span><div><h2><UiText text={"Account"}/></h2><p>{<UiText text={email || 'Guest profile on this device'}/>}</p></div></div>
      <button className="button outline" onClick={account}>{<UiText text={email ? 'Manage account' : 'Sign in'}/>}</button>
      {!installed && <button className="button outline install-setting" onClick={install}><Download size={17} /> <UiText text={"Install app"}/></button>}
    </section>
    <section className="panel settings-panel"><div className="settings-title"><span className="row-icon mint"><Download size={21}/></span><div><h2><UiText text={"Offline & Downloads"}/></h2><p><UiText text={"Download study packs, practise without internet and sync your personal activity."}/></p></div></div><button className="button primary" onClick={offline}><UiText text={"Open Offline Center"}/></button></section>
    <details className="panel settings-panel learner-help">
      <summary><UiText text={"Help with getting started"}/></summary>
      <dl>
        <div><dt><UiText text={"Start at the right level"}/></dt><dd><UiText text={"Choose your current level in setup. Levels above Beginner include a 10-question placement check."}/></dd></div>
        <div><dt><UiText text={"Continue on another device"}/></dt><dd><UiText text={"Sign in with the same email on both devices. Look in Spam if the sign-in email does not arrive."}/></dd></div>
        <div><dt><UiText text={"Receive study reminders"}/></dt><dd><UiText text={"Sign in, save your reminder time, and enable notifications on each device. On iPhone, install Brahmastra from Safari’s Add to Home Screen menu first."}/></dd></div>
      </dl>
    </details>
  </div>;
}
