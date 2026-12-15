// Shared UI sound preferences and Web Audio engine. Speech/recording are independent.
export type SoundCue = 'start' | 'tap' | 'correct' | 'wrong' | 'combo' | 'next' | 'pass' | 'retry' | 'finish' | 'nav';
type Cue = { notes: number[]; duration: number; type: OscillatorType; peak: number; spacing: number };
const cues: Record<SoundCue, Cue> = {
  nav: { notes: [587,880], duration: .095, type: 'sine', peak: .37, spacing: .055 },
  start: { notes: [392,523,659,784], duration: .17, type: 'triangle', peak: .46, spacing: .10 },
  tap: { notes: [650], duration: .09, type: 'triangle', peak: .40, spacing: .06 },
  correct: { notes: [659,880,1047], duration: .17, type: 'triangle', peak: .55, spacing: .085 },
  wrong: { notes: [330,247], duration: .16, type: 'triangle', peak: .50, spacing: .12 },
  combo: { notes: [523,659,784,1047,1319], duration: .17, type: 'triangle', peak: .48, spacing: .085 },
  next: { notes: [480,680], duration: .085, type: 'triangle', peak: .40, spacing: .06 },
  pass: { notes: [523,659,784,1047,784,1047], duration: .21, type: 'triangle', peak: .55, spacing: .12 },
  retry: { notes: [392,330,440], duration: .17, type: 'triangle', peak: .46, spacing: .12 },
  finish: { notes: [523,659,784,1047], duration: .19, type: 'triangle', peak: .52, spacing: .11 },
};
const key = 'brahmastra-sound-volume';
const previousKey = 'brahmastra-sound-last-volume';
const defaultVolume = .8;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function savedVolume(key: string): number | null {
  const raw = read(key);
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? clamp(n) : null;
}
function initialVolume() {
  const global = savedVolume(key);
  if (global !== null) return global;
  const practice = savedVolume('brahmastra-practice-volume');
  // Do not unexpectedly re-enable sound if either old section was muted.
  if (practice === 0 || read('brahmastra-games-sound') === 'off') return 0;
  return practice ?? defaultVolume;
}
let volume = initialVolume();
let previous = savedVolume(previousKey) || volume || savedVolume('brahmastra-practice-volume') || defaultVolume;
const listeners = new Set<() => void>();
let audio: AudioContext | null = null;
let master: GainNode | null = null;
let limiter: DynamicsCompressorNode | null = null;
let lastTap = -Infinity;
export const getSoundVolume = () => volume;
export function subscribeSoundVolume(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function applyVolume(value: number) {
  if (value === volume) return;
  volume = value;
  if (value > 0) previous = value;
  if (master) master.gain.value = volume; // Mute also silences notes already scheduled.
  lastTap = -Infinity;
  listeners.forEach(listener => listener());
}
export function setSoundVolume(value: number) {
  if (!Number.isFinite(value)) return;
  applyVolume(clamp(value));
  try {
    window.localStorage.setItem(key, String(volume));
    window.localStorage.setItem(previousKey, String(previous));
  } catch { /* Preferences still work in memory. */ }
}
export function toggleSound() {
  setSoundVolume(volume > 0 ? 0 : previous);
  if (volume > 0) playSound('tap');
}
export function playSound(cue: SoundCue) {
  if (!volume || typeof window === 'undefined') return;
  // A local feedback handler and the global click listener can see the same tap.
  if (cue === 'tap') {
    const now = performance.now();
    if (now - lastTap < 100) return;
    lastTap = now;
  }
  try {
    const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    if (!audio || audio.state === 'closed') {
      audio = new Audio();
      master = audio.createGain();
      master.gain.value = volume;
      limiter = audio.createDynamicsCompressor();
      // Control overlapping notes without squashing the entire cue to a whisper.
      limiter.threshold.value = -8;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = .003;
      limiter.release.value = .09;
      limiter.connect(master).connect(audio.destination);
    }
    const context = audio, output = limiter;
    if (!output) return;
    const play = () => {
      if (!volume || context.state !== 'running') return;
      const c = cues[cue], start = context.currentTime;
      c.notes.forEach((frequency, i) => {
        const when = start + i * c.spacing;
        const oscillator = context.createOscillator(), gain = context.createGain();
        oscillator.type = c.type;
        oscillator.frequency.setValueAtTime(frequency, when);
        if (cue === 'tap' || cue === 'next') oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.22, when + c.duration);
        gain.gain.setValueAtTime(.0001, when);
        gain.gain.exponentialRampToValueAtTime(c.peak, when + .009);
        gain.gain.exponentialRampToValueAtTime(.0001, when + c.duration);
        oscillator.connect(gain).connect(output);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(when);
        oscillator.stop(when + c.duration + .01);
      });
    };
    if (context.state === 'running') play();
    else void context.resume().then(play).catch(() => {});
  } catch { /* Audio is optional; a blocked browser must never block learning. */ }
}
let installed = false;
export function installGlobalSound() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const clickable = 'button, a[href], summary, [role="button"], [role="tab"], input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"]';
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest(clickable);
    if (!control || control.closest('[data-sound="off"], [aria-disabled="true"], [inert]') || control.matches(':disabled')) return;
    playSound('tap');
  }, true);
  document.addEventListener('change', event => {
    if (event.target instanceof HTMLSelectElement && !event.target.disabled && !event.target.closest('[data-sound="off"], [aria-disabled="true"], [inert]')) playSound('tap');
  }, true);
  // Enter in a form should sound like clicking its submit button.
  document.addEventListener('submit', event => {
    if (event.target instanceof Element && !event.target.closest('[data-sound="off"]')) playSound('tap');
  }, true);
  window.addEventListener('storage', event => {
    if (event.key === key) applyVolume(savedVolume(key) ?? defaultVolume);
  });
}
