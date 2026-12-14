import { createRoot } from 'react-dom/client';
import { App } from './App';
import { scheduleVoicePreload, stopSpeech } from './speech';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/manrope/wght.css';
import '@fontsource/noto-sans-devanagari/devanagari-400.css';
import '@fontsource/noto-sans-devanagari/devanagari-600.css';
import '@fontsource/noto-sans-devanagari/devanagari-700.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);
scheduleVoicePreload();
window.addEventListener('pagehide', stopSpeech);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).catch(console.error);
  });
}
