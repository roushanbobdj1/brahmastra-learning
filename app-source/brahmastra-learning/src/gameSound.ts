type Cue = 'tap' | 'correct' | 'wrong' | 'finish';
let audio: AudioContext | null = null;

export function playGameSound(cue: Cue, enabled: boolean) {
  if (!enabled || typeof window === 'undefined' || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const notes = cue === 'correct' ? [660, 880] : cue === 'wrong' ? [330, 240] : cue === 'finish' ? [523, 659, 784] : [440];
    const start = audio.currentTime;
    notes.forEach((frequency, index) => {
      const oscillator = audio!.createOscillator();
      const gain = audio!.createGain();
      const when = start + index * (cue === 'tap' ? 0 : .085);
      oscillator.type = cue === 'wrong' ? 'triangle' : 'sine';
      oscillator.frequency.setValueAtTime(frequency, when);
      gain.gain.setValueAtTime(.0001, when);
      gain.gain.exponentialRampToValueAtTime(cue === 'tap' ? .025 : .045, when + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, when + .13);
      oscillator.connect(gain).connect(audio!.destination);
      oscillator.start(when);
      oscillator.stop(when + .14);
    });
  } catch {
    // Audio is optional: game input still works if a browser blocks Web Audio.
  }
}
