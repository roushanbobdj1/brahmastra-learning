// One playback owner prevents overlapping clips and stale completion callbacks.
let stopCurrent: (() => void) | undefined;
export function stopSpeech() { stopCurrent?.(); }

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

export function playSpeech(text: string, language = 'en', events: {
  start?: () => void; end?: () => void; stop?: () => void; error?: (message:string) => void;
} = {}, rate = .86) {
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
  const stop = () => {
    if (!alive) return;
    alive = false; clearTimeout(timer); clearTimeout(startTimer);
    document.removeEventListener('visibilitychange', hidden);
    if (stopCurrent === stop) { stopCurrent = undefined; engine.cancel(); }
    current = undefined; events.stop?.();
  };
  function hidden() { if (document.hidden) stop(); }
  document.addEventListener('visibilitychange',hidden);
  stopCurrent = stop;
  const fail = (reason = 'Voice could not play. Check your device speech voices, then try again.') => {
    stop(); events.error?.(reason);
  };
  // Short chunks avoid browser speech engines stopping in the middle of long text.
  const parts = speechParts(text.replace(/\s+/g,' '),language).flatMap(part =>
    (part.text.match(/.{1,160}(?:\s|$)|\S{1,160}/g) ?? []).map(chunk => ({text:chunk,lang:part.lang})));
  let index = 0;
  function next() {
    if (!alive) return;
    const part = parts[index++];
    if (!part) { stop(); events.end?.(); return; }
    const utterance = new SpeechSynthesisUtterance(part.text);
    current = utterance; // Retain the utterance until the engine finishes it.
    const voices = engine.getVoices();
    utterance.lang = part.lang;
    utterance.voice = voices.find(v => v.lang.toLowerCase().replace('_','-') === part.lang.toLowerCase())
      ?? voices.find(v => v.lang.toLowerCase().startsWith(part.lang.slice(0,2))) ?? null;
    utterance.rate = Math.max(.6, Math.min(1.1, rate));
    utterance.onstart = () => { if (alive && current === utterance) { clearTimeout(startTimer); events.start?.(); } };
    utterance.onend = () => { if (alive && current === utterance) { clearTimeout(timer); clearTimeout(startTimer); next(); } };
    utterance.onerror = event => { if (alive && event.error !== 'interrupted' && event.error !== 'canceled') fail(); else if (alive) stop(); };
    timer = setTimeout(fail,45000);
    startTimer = setTimeout(() => {
      if (alive && current === utterance && !engine.speaking) fail('Audio did not start. Turn up media volume and check your device speech voices, then try again.');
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
