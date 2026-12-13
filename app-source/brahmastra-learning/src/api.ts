import { createClient } from '@supabase/supabase-js';
import content from './content.json';
import course from './course.json';
import { levels } from './types';
import type { Article, Lesson, Profile, Progress, QuestionWithAnswer, Quiz, QuizMode, Reminder, Result, Track, Level, StartingLevels } from './types';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const supabase = url && key ? createClient(new URL(url, window.location.origin).href, key) : null;
export const vapidKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim() || '';
export const initialLessons = [...content.lessons, ...course.lessons] as Lesson[];
export const initialArticles = content.articles as Article[];

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
export const initialProfile: Profile = { track: 'en', goal: 15, timezone: zone };
export const initialReminder: Reminder = { enabled: false, local_time: '19:30', weekdays: [0, 1, 2, 3, 4, 5, 6], timezone: zone };

const guestKey = 'brahmastra-guest-v1';
const levelKey = { en: 'brahmastra_english_starting_level', hi: 'brahmastra_hindi_starting_level' } as const;

function readStartingLevels(metadata: Record<string, unknown>): StartingLevels {
  const startingLevels: StartingLevels = {};
  for (const track of ['en', 'hi'] as const) {
    const level = levels.find(candidate => candidate === metadata[levelKey[track]]);
    if (level) startingLevels[track] = level;
  }
  return startingLevels;
}
const dailyQuestions = content.questions as QuestionWithAnswer[];
const weeklyQuestions = course.questions as QuestionWithAnswer[];
type GuestData = {
  profile: Profile;
  startingLevels: StartingLevels;
  progress: Progress[];
  reminder: Reminder;
  results: Result[];
  quizzes: Record<string, Quiz>;
  weeklyResults: Record<string, Result>;
};

function localData(): GuestData {
  const empty = { profile: initialProfile, startingLevels: {}, progress: [], reminder: initialReminder, results: [], quizzes: {}, weeklyResults: {} };
  try { return { ...empty, ...JSON.parse(localStorage.getItem(guestKey) || '{}') }; }
  catch { return empty; }
}

function saveLocal(changes: Partial<GuestData>) {
  localStorage.setItem(guestKey, JSON.stringify({ ...localData(), ...changes }));
}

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

function guestQuiz(period: string, track: Track, mode: QuizMode): Quiz {
  const data = localData();
  const weekly = mode === 'weekly';
  const key = weekly ? 'weekly:' + period : period;
  const previous = data.quizzes[key];
  if (previous) return { ...previous, result: weekly ? data.weeklyResults[period] : undefined };

  const ordinal = Math.floor(Date.parse(period) / (weekly ? 604_800_000 : 86_400_000));
  const take = (bank: QuestionWithAnswer[], kind: QuestionWithAnswer['kind'], count: number, stride: number) => {
    const group = bank.filter((question) => question.kind === kind);
    return Array.from({ length: count }, (_, index) => group[(ordinal * stride + index) % group.length]);
  };
  const language = weekly
    ? [...take(weeklyQuestions, track, 4, 4), ...take(dailyQuestions, track, 2, 2)]
    : take(dailyQuestions, track, 3, 3);
  const questions = [...language, ...take(dailyQuestions, 'gk', 1, 1), ...take(dailyQuestions, 'skill', 1, 1)]
    .map(({ id, kind, prompt, options }) => ({ id, kind, prompt, options }));
  const quiz = { day: period, questions };
  saveLocal({ quizzes: { ...data.quizzes, [key]: quiz } });
  return quiz;
}

function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function loadGuestDashboard() {
  const cacheKey = 'brahmastra-public-catalog-v1';
  let catalog = { lessons: initialLessons, articles: initialArticles };
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) catalog = JSON.parse(cached);
  } catch { /* Bundled catalog remains available. */ }
  if (supabase && navigator.onLine) {
    try {
      const signal = AbortSignal.timeout(3500);
      const [lessons, articles] = await Promise.all([
        supabase.from('lessons').select('data').order('position').abortSignal(signal),
        supabase.from('articles').select('data').order('position').abortSignal(signal),
      ]);
      catalog = { lessons: (unwrap(lessons) ?? []).map(row => row.data) as Lesson[],
        articles: (unwrap(articles) ?? []).map(row => row.data) as Article[] };
      localStorage.setItem(cacheKey, JSON.stringify(catalog));
    } catch { /* Keep the most recent catalog for offline study. */ }
  }
  return { ...localData(), ...catalog };
}

export async function loadDashboard(userId: string | null) {
  if (supabase && userId) {
    unwrap(await supabase.from('profiles').upsert({ user_id: userId, ...initialProfile }, { ignoreDuplicates: true }));
    const [profile, progress, reminder, results, lessons, articles, account] = await Promise.all([
      supabase.from('profiles').select('track,goal,timezone').maybeSingle(),
      supabase.from('lesson_progress').select('lesson_id,completed_day'),
      supabase.from('reminders').select('enabled,local_time,weekdays,timezone').maybeSingle(),
      supabase.from('quiz_results').select('day,score,total,answers').order('day', { ascending: false }).limit(500),
      supabase.from('lessons').select('data').order('position'),
      supabase.from('articles').select('data').order('position'),
      supabase.auth.getUser(),
    ]);
    if (account.error) throw new Error(account.error.message);
    return {
      profile: (unwrap(profile) as Profile | null) ?? initialProfile,
      startingLevels: readStartingLevels(account.data.user?.user_metadata ?? {}),
      progress: unwrap(progress) as Progress[],
      reminder: (unwrap(reminder) as Reminder | null) ?? initialReminder,
      results: unwrap(results) as Result[],
      lessons: (unwrap(lessons) ?? []).map((row) => row.data) as Lesson[],
      articles: (unwrap(articles) ?? []).map((row) => row.data) as Article[],
    };
  }
  return loadGuestDashboard();
}

export async function recordLesson(userId: string | null, lesson: Lesson, day: string) {
  if (supabase && userId) {
    const { error } = await supabase.rpc('complete_lesson', { lesson_key: lesson.id, default_timezone: zone });
    if (error) throw new Error(error.message);
  } else {
    const current = localData().progress;
    if (!current.some((item) => item.lesson_id === lesson.id)) {
      saveLocal({ progress: [...current, { lesson_id: lesson.id, completed_day: day }] });
    }
  }
}

export async function loadQuiz(userId: string | null, period: string, profile: Profile, mode: QuizMode) {
  if (!userId || !supabase) {
    const data = localData();
    const key = mode === 'weekly' ? 'weekly:' + period : period;
    if (data.quizzes[key]) return guestQuiz(period, profile.track, mode);
    if (supabase && navigator.onLine) {
      try {
        const online = unwrap(await supabase.rpc('guest_quiz_edition', {
          quiz_mode: mode, quiz_period: period, chosen_track: profile.track,
          chosen_level: data.startingLevels[profile.track] ?? 'Beginner',
        }).abortSignal(AbortSignal.timeout(3500))) as Quiz;
        if (online?.edition) {
          const latest = localData().quizzes;
          const edition = latest[key] ?? online;
          saveLocal({ quizzes: { ...latest, [key]: edition } });
          return edition;
        }
      } catch { /* Fall back to the bundled quiz when the online edition is unavailable. */ }
    }
    return guestQuiz(period, profile.track, mode);
  }
  const args = { default_timezone: profile.timezone };
  if (mode === 'daily') return unwrap(await supabase.rpc('get_daily_quiz', args)) as Quiz;
  const existing = unwrap(await supabase.rpc('get_weekly_quiz', args)) as Quiz | null;
  if (existing) return existing;
  const { error } = await supabase.functions.invoke('weekly-review', { body: {} });
  if (error) {
    if ('context' in error) {
      const info = await (error.context as Response).json().catch(() => null);
      if (typeof info?.error === 'string') throw new Error(info.error);
    }
    throw new Error('Weekly test generation is unavailable. Try again shortly.');
  }
  const generated = unwrap(await supabase.rpc('get_weekly_quiz', args)) as Quiz | null;
  if (!generated) throw new Error('Weekly test is being prepared. Try again shortly.');
  return generated;
}

export async function submitQuiz(userId: string | null, quiz: Quiz, choices: Record<string, number>, mode: QuizMode) {
  const weekly = mode === 'weekly';
  if (supabase && userId) {
    const response = weekly
      ? await supabase.rpc('submit_weekly_quiz', { quiz_week: quiz.day, picks: choices })
      : await supabase.rpc('submit_daily_quiz', { quiz_day: quiz.day, picks: choices });
    return unwrap(response) as Result;
  }
  const data = localData();
  const existing = weekly ? data.weeklyResults[quiz.day] : data.results.find((result) => result.day === quiz.day);
  if (existing) return existing;
  if (quiz.edition) {
    if (!supabase || !navigator.onLine) throw new Error('Reconnect to grade this online quiz. Your answers are still here.');
    const result = unwrap(await supabase.rpc('grade_guest_edition', { edition_id: quiz.edition, picks: choices })) as Result;
    const latest = localData();
    saveLocal(weekly
      ? { weeklyResults: { ...latest.weeklyResults, [result.day]: result } }
      : { results: [result, ...latest.results.filter(item => item.day !== result.day)] });
    return result;
  }
  const bank = weekly ? [...weeklyQuestions, ...dailyQuestions] : dailyQuestions;
  const answers: Result['answers'] = {};
  let score = 0;
  for (const question of quiz.questions) {
    const original = bank.find((entry) => entry.id === question.id);
    if (!original) throw new Error('Question unavailable.');
    const selected = choices[question.id];
    if (!Number.isInteger(selected) || selected < 0 || selected >= question.options.length) {
      throw new Error('Choose an answer for each question.');
    }
    if (original.answer === selected) score += 1;
    answers[question.id] = { selected, correct: original.answer, explanation: original.explanation };
  }
  const result = { day: quiz.day, score, total: quiz.questions.length, answers };
  saveLocal(weekly
    ? { weeklyResults: { ...data.weeklyResults, [result.day]: result } }
    : { results: [result, ...data.results] });
  return result;
}

export async function setStartingLevel(userId: string | null, track: Track, level: Level) {
  if (supabase && userId) {
    unwrap(await supabase.from('profiles').update({ track }).eq('user_id', userId));
    const { error } = await supabase.auth.updateUser({ data: { [levelKey[track]]: level } });
    if (error) throw new Error(error.message);
  } else {
    const guest = localData();
    saveLocal({ profile: { ...guest.profile, track }, startingLevels: { ...guest.startingLevels, [track]: level } });
  }
}

export async function saveProfile(userId: string | null, profile: Profile) {
  if (supabase && userId) {
    unwrap(await supabase.from('profiles').upsert({ user_id: userId, ...profile }));
  } else {
    saveLocal({ profile });
  }
}

export async function saveReminder(userId: string | null, reminder: Reminder) {
  if (supabase && userId) {
    unwrap(await supabase.rpc('set_study_reminder', {
      reminder_enabled: reminder.enabled, reminder_time: reminder.local_time,
      reminder_days: reminder.weekdays, reminder_timezone: reminder.timezone,
    }));
  } else {
    saveLocal({ reminder });
  }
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
