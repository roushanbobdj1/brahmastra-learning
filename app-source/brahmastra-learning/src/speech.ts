import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './api';

type Language = 'en' | 'hi';
type Voice = 'Kore' | 'Puck';
type SpeechEvents = {
  start?: () => void;
  stop?: () => void;
  end?: () => void;
  error?: (message: string) => void;
};

const voiceKey = 'brahmastra-gemini-voices';
const welcome = 'Hello! Welcome to Brahmastra.';
const cache = new Map<string, AudioBuffer>();
const pending = new Map<string, Promise<AudioBuffer>>();
const maxCacheSamples = 24_000 * 120;
let cacheSamples = 0;
let context: AudioContext | undefined;
let current: (() => void) | undefined;

export function savedVoice(language: Language): Voice {
  try {
    const choice = JSON.parse(localStorage.getItem(voiceKey) || '{}')[language];
    if (choice === 'Kore' || choice === 'Puck') return choice;
    return JSON.parse(localStorage.getItem('brahmastra-local-voices') || '{}')[language] === 'satvik' ? 'Puck' : 'Kore';
  } catch { return 'Kore'; }
}

export function chooseVoice(language: Language, voice: Voice) {
  localStorage.setItem(voiceKey, JSON.stringify({ en: savedVoice('en'), hi: savedVoice('hi'), [language]: voice }));
  stopSpeech();
}

export function stopSpeech() { current?.(); }

function remember(key: string, buffer: AudioBuffer) {
  if (buffer.length > maxCacheSamples) return;
  while (cache.size >= 80 || cacheSamples + buffer.length > maxCacheSamples) {
    const oldest = cache.keys().next().value!;
    cacheSamples -= cache.get(oldest)!.length;
    cache.delete(oldest);
  }
  cache.set(key, buffer);
  cacheSamples += buffer.length;
}

async function loadAudio(audio: AudioContext, text: string, language: Language, voice: Voice) {
  if (!supabase) throw new Error('Gemini voice is unavailable in this app setup.');
  const body = text === welcome && language === 'en' ? { sample: 'welcome' } : { text, language, voice };
  const deadline = AbortSignal.timeout(38000);
  let pendingAttempts = 0;
  while (!deadline.aborted) {
    const { data, error } = await supabase.functions.invoke<Blob>('lesson-voice', { body, signal: deadline });
    if (data instanceof Blob && data.size) return audio.decodeAudioData(await data.arrayBuffer());
    if (error instanceof FunctionsHttpError) {
      if (error.context.status === 409) {
        // Another request is preparing this clip. Avoid holding Listen for 30+ seconds.
        if (++pendingAttempts >= 3) break;
        const delay = new Promise(resolve => window.setTimeout(resolve, 1200));
        await delay;
        continue;
      }
      const detail = await error.context.json().catch(() => null);
      if (typeof detail?.error === 'string') throw new Error(detail.error);
    }
    break;
  }
  throw new Error('Gemini voice is temporarily unavailable. Try again shortly.');
}

function getAudio(audio: AudioContext, value: string, language: Language) {
  const text = value.normalize('NFC').replace(/\s+/gu, ' ').trim();
  if (!text) return Promise.reject(new Error('There are no words to read.'));
  const voice = savedVoice(language);
  const key = JSON.stringify([text, language, voice]);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return Promise.resolve(cached);
  }
  const active = pending.get(key);
  if (active) return active;
  const request = loadAudio(audio, text, language, voice)
    .then(buffer => { remember(key, buffer); return buffer; })
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function prefetchSpeech(_text: string, _language: Language, _delay = 0) {
  // TTS has a small daily quota. Only request a new clip when the learner taps Listen.
  return () => undefined;
}

export function playSpeech(text: string, lang = 'en', events: SpeechEvents = {}, rate = .86) {
  stopSpeech();
  let live = true;
  let source: AudioBufferSourceNode | undefined;
  let utterance: SpeechSynthesisUtterance | undefined;
  function finish() {
    live = false;
    if (current === stop) current = undefined;
    document.removeEventListener('visibilitychange', hide);
    events.stop?.();
  }
  function stop() {
    if (!live) return;
    finish();
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    if (utterance) {
      utterance.onend = null;
      utterance.onerror = null;
      window.speechSynthesis.cancel();
    }
  }
  function hide() { if (document.hidden) stop(); }
  document.addEventListener('visibilitychange', hide);
  current = stop;

  const language = lang.startsWith('hi') ? 'hi' : 'en';
  function browserVoice(reason: unknown) {
    if (!live) return;
    if (!text.trim() || !('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      stop();
      events.error?.(reason instanceof Error ? reason.message : 'Audio could not play.');
      return;
    }
    try {
      const speech = window.speechSynthesis;
      speech.cancel();
      utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.rate = Math.max(.6, Math.min(1.1, rate));
      const voices = speech.getVoices();
      utterance.voice = voices.find(voice => voice.lang.toLowerCase() === utterance!.lang.toLowerCase())
        ?? voices.find(voice => voice.lang.toLowerCase().startsWith(language)) ?? null;
      utterance.onstart = () => { if (live) events.start?.(); };
      utterance.onend = () => { if (live) { finish(); events.end?.(); } };
      utterance.onerror = () => { if (live) { stop(); events.error?.('Browser voice could not play.'); } };
      speech.speak(utterance);
    } catch {
      stop();
      events.error?.('Browser voice could not play.');
    }
  }

  let audio: AudioContext;
  let unlocked: Promise<void>;
  try {
    audio = context ??= new AudioContext({ sampleRate: 24000 });
    unlocked = audio.resume();
  } catch (error) {
    browserVoice(error);
    return stop;
  }
  void Promise.all([unlocked, getAudio(audio, text, language)]).then(([, buffer]) => {
    if (!live) return;
    const playback = audio.createBufferSource();
    playback.buffer = buffer;
    playback.playbackRate.value = Math.max(.6, Math.min(1.1, rate)) / .86;
    playback.connect(audio.destination);
    playback.onended = () => {
      playback.disconnect();
      if (!live) return;
      finish();
      events.end?.();
    };
    playback.start();
    source = playback;
    events.start?.();
  }).catch(error => {
    browserVoice(error);
  });
  return stop;
}
