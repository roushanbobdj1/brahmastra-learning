// One playback owner prevents overlapping clips and stale completion callbacks.
let stopCurrent: (() => void) | undefined;
export function stopSpeech() { stopCurrent?.(); }

const voiceKey = 'brahmastra-lesson-voices';
type VoiceLanguage = 'en' | 'hi';
export function savedVoice(language: VoiceLanguage): string {
  try { return JSON.parse(localStorage.getItem(voiceKey) || '{}')[language] || ''; }
  catch { return ''; }
}
export function chooseVoice(language: VoiceLanguage, voiceURI: string) {
  const choices = { en: savedVoice('en'), hi: savedVoice('hi'), [language]: voiceURI };
  localStorage.setItem(voiceKey, JSON.stringify(choices));
  stopSpeech();
}
export function preferredVoice(voices: SpeechSynthesisVoice[], language: VoiceLanguage): SpeechSynthesisVoice | null {
  const selected = savedVoice(language);
  const code = language === 'hi' ? 'hi' : 'en';
  const candidates = voices.filter(voice => voice.lang.toLowerCase().replace('_', '-').startsWith(code));
  if (selected) {
    const match = candidates.find(voice => voice.voiceURI === selected);
    if (match) return match;
  }
  return candidates.find(voice => voice.lang.toLowerCase().replace('_', '-') === `${code}-in`)
    ?? candidates.find(voice => /india|indian/i.test(voice.name))
    ?? candidates[0] ?? null;
}

export function speechParts(text: string, language = 'en') {
  // Switch voices for Hindi embedded in English instructions or meanings.
  let lang = language.startsWith('hi') ? 'hi-IN' : 'en-IN';
  return (text.match(/[\u0900-\u097f]+|[A-Za-z]+|[^A-Za-z\u0900-\u097f]+/g) ?? []).reduce<{text:string;lang:string}[]>((parts, token) => {
    const next = /[\u0900-\u097f]/.test(token) ? 'hi-IN' : /[A-Za-z]/.test(token) ? 'en-IN' : lang;
    if (next !== lang || !parts.length) parts.push({text:token,lang:next});
    else parts[parts.length-1].text += token;
    lang = next;
    return parts;
  }, []).filter(part => part.text.trim());
}

// Keep spoken quiz text free of punctuation and symbols (including option markers).
// Preserve Unicode letters, combining marks and numbers so Hindi matras still work.
export function quizSpeechText(text: string) {
  return text.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function playSpeech(text: string, language = 'en', events: {
  start?: () => void; end?: () => void; stop?: () => void; error?: (message:string) => void;
} = {}, rate = .86, mode: 'mixed' | 'quiz' = 'mixed') {
  stopSpeech();
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    events.error?.('Voice playback is unavailable in this browser. Try Chrome or Safari with speech voices enabled.');
    return () => {};
  }
  const engine = window.speechSynthesis;
  let alive = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  let current: SpeechSynthesisUtterance | undefined;
  const stop = (cancelEngine = true) => {
    if (!alive) return;
    alive = false; clearTimeout(timer); clearTimeout(startTimer);
    document.removeEventListener('visibilitychange', hidden);
    if (stopCurrent === stop) { stopCurrent = undefined; if (cancelEngine) engine.cancel(); }
    current = undefined; events.stop?.();
  };
  function hidden() { if (document.hidden) stop(); }
  document.addEventListener('visibilitychange',hidden);
  stopCurrent = stop;
  const fail = (reason = 'Voice could not play. Check your device speech voices, then try again.') => {
    stop(); events.error?.(reason);
  };
  // Short chunks avoid browser speech engines stopping in the middle of long text.
  const cleanText = mode === 'quiz' ? quizSpeechText(text) : text.replace(/\s+/g,' ');
  const languageCode = language.startsWith('hi') ? 'hi-IN' : 'en-IN';
  const missingHindiVoice = 'Hindi voice is unavailable on this phone. In Settings → Lesson voice, test Hindi (India) and enable a Hindi speech voice on your device.';
  const parts = (mode === 'quiz' ? [{text:cleanText,lang:languageCode}] : speechParts(cleanText,language)).flatMap(part =>
    (part.text.match(/.{1,160}(?:\s|$)|\S{1,160}/g) ?? []).map(chunk => ({text:chunk,lang:part.lang})));
  if (!parts.length) { stop(false); events.error?.('There are no words to read in this quiz item.'); return stop; }
  let index = 0;
  let fallbackTried = false;
  function next() {
    if (!alive) return;
    const part = parts[index++];
    if (!part) { stop(false); events.end?.(); return; }
    const utterance = new SpeechSynthesisUtterance(part.text);
    let began = false;
    current = utterance; // Retain the utterance until the engine finishes it.
    const voices = engine.getVoices();
    utterance.lang = part.lang;
    utterance.voice = fallbackTried && mode === 'quiz' ? null : preferredVoice(voices, part.lang.startsWith('hi') ? 'hi' : 'en');
    utterance.rate = Math.max(.6, Math.min(1.1, rate));
    utterance.onstart = () => { if (alive && current === utterance) { began = true; clearTimeout(startTimer); events.start?.(); } };
    utterance.onend = () => { if (alive && current === utterance) { clearTimeout(timer); clearTimeout(startTimer); next(); } };
    utterance.onerror = event => {
      if (!alive || current !== utterance) return; // Expected after our own cancel.
      if (mode === 'quiz' && part.lang !== 'hi-IN' && utterance.voice && !began && !fallbackTried) {
        fallbackTried = true;
        clearTimeout(timer); clearTimeout(startTimer);
        index -= 1;
        next(); // Try the phone's default speech voice once.
        return;
      }
      fail(part.lang === 'hi-IN' && !utterance.voice ? missingHindiVoice : event.error === 'canceled' || event.error === 'interrupted'
        ? 'Audio was interrupted by the browser. Tap Listen again; if it continues, check your device speech voice.'
        : 'Voice could not play. Check your device speech voices, then try again.');
    };
    timer = setTimeout(fail,45000);
    startTimer = setTimeout(() => {
      if (alive && current === utterance && !engine.speaking) fail(part.lang === 'hi-IN' && !utterance.voice
        ? missingHindiVoice : 'Audio did not start. Turn up media volume and check your device speech voices, then try again.');
    },8000);
    try {
      if (engine.paused) engine.resume();
      engine.speak(utterance);
    } catch { fail(); }
  }
  // Calling speak during the user's tap preserves the gesture required by mobile browsers.
  next();
  return stop;
}
