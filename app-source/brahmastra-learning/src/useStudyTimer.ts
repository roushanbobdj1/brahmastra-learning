import { useEffect } from 'react';
import { studyRpc } from './study';

export function useStudyTimer(userId: string | null, lessonId: string) {
  useEffect(() => {
    if (!userId || !crypto.randomUUID) return;
    const device = crypto.randomUUID();
    let lastInput = 0;
    let lastPing = 0;
    const ping = () => {
      const now = Date.now();
      if (document.hidden || !document.hasFocus() || now - lastInput > 45_000 || now - lastPing < 15_000) return;
      lastPing = now;
      void studyRpc('study_heartbeat', { device_key: device, lesson_key: lessonId }).catch(() => undefined);
    };
    const input = (event: Event) => {
      if (!event.isTrusted) return;
      lastInput = Date.now();
      ping();
    };
    const pause = () => { lastInput = 0; };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(event => document.addEventListener(event, input, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', pause);
    window.addEventListener('blur', pause);
    const timer = window.setInterval(ping, 1000);
    return () => {
      clearInterval(timer);
      events.forEach(event => document.removeEventListener(event, input, true));
      document.removeEventListener('visibilitychange', pause);
      window.removeEventListener('blur', pause);
    };
  }, [userId, lessonId]);
}
