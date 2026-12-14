import { createClient } from '@supabase/supabase-js';
import type { Profile, Quiz, QuizMode, Reminder, Result } from './types';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const supabase = url && key ? createClient(new URL(url, window.location.origin).href, key) : null;
export const vapidKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim() || '';

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
export const initialProfile: Profile = { track: 'en', goal: 15, timezone: zone };
export const initialReminder: Reminder = { enabled: false, local_time: '19:30', weekdays: [0, 1, 2, 3, 4, 5, 6], timezone: zone };

export function dayIn(timezone: string, time = new Date()) {
  const fields = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(time);
  const pick = (part: string) => fields.find((field) => field.type === part)?.value;
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

export function addDays(day: string, count: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function streakDays(active: Set<string>, today: string) {
  let cursor = active.has(today) ? today : addDays(today, -1);
  let days = 0;
  while (active.has(cursor)) {
    days += 1;
    cursor = addDays(cursor, -1);
  }
  return days;
}

export function weekStart(day: string) {
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export async function loadQuiz(userId: string | null, _period: string, profile: Profile, mode: QuizMode): Promise<Quiz> {
  if (!supabase || !userId) throw new Error('Sign in to take a quiz.');
  const args = { default_timezone: profile.timezone };
  if (mode === 'daily') return unwrap(await supabase.rpc('get_daily_quiz', args)) as Quiz;
  const edition = unwrap(await supabase.rpc('get_weekly_quiz', args)) as Quiz | null;
  if (!edition) throw new Error('Weekly test is being prepared. Try again shortly.');
  return edition;
}

export async function submitQuiz(userId: string | null, quiz: Quiz, choices: Record<string, number>, mode: QuizMode): Promise<Result> {
  if (!supabase || !userId) throw new Error('Sign in to save your quiz.');
  const response = mode === 'weekly'
    ? await supabase.rpc('submit_weekly_quiz', { quiz_week: quiz.day, picks: choices })
    : await supabase.rpc('submit_daily_quiz', { quiz_day: quiz.day, picks: choices });
  return unwrap(response) as Result;
}

export async function saveProfile(userId: string | null, profile: Profile) {
  if (!supabase || !userId) throw new Error('Sign in to save preferences.');
  unwrap(await supabase.from('profiles').upsert({ user_id: userId, ...profile }));
}

export async function saveReminder(userId: string | null, reminder: Reminder) {
  if (!supabase || !userId) throw new Error('Sign in to save reminders.');
  unwrap(await supabase.rpc('set_study_reminder', {
    reminder_enabled: reminder.enabled, reminder_time: reminder.local_time,
    reminder_days: reminder.weekdays, reminder_timezone: reminder.timezone,
  }));
}

function publicKeyBytes(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
}

export async function enableDevicePush() {
  if (!supabase || !vapidKey) throw new Error('Cloud push is waiting for deployment configuration.');
  const registration = await worker();
  const current = await registration.pushManager.getSubscription();
  const subscription = current ?? await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: publicKeyBytes(vapidKey),
  });
  const json = subscription.toJSON();
  try {
    unwrap(await supabase.rpc('register_push_device', {
      device_endpoint: subscription.endpoint, device_p256dh: json.keys?.p256dh, device_auth: json.keys?.auth,
    }));
  } catch (error) {
    if (!current) await subscription.unsubscribe().catch(() => false);
    throw error;
  }
}

export async function disableDevicePush() {
  const registration = await navigator.serviceWorker?.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  let remoteError: unknown;
  if (supabase) {
    try { unwrap(await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)); }
    catch (error) { remoteError = error; }
  }
  if (!(await subscription.unsubscribe()) && remoteError) throw remoteError;
}

export async function remoteTest() {
  if (!supabase) return;
  const registration = await worker();
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) throw new Error('Enable notifications on this device first.');
  const response = await supabase.functions.invoke('push-reminders', {
    body: { operation: 'test', endpoint: subscription.endpoint },
  });
  if (response.error) throw new Error('Test push failed. Check that the device and backend are configured.');
}

export async function worker() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration?.active) throw new Error('Open the installed or HTTPS production app to enable device notifications.');
  return registration;
}
