import { createRoot } from 'react-dom/client';
import { Suspense } from 'react';
import { StartupLoader } from './StartupLoader';
import { App } from './App';
import { installGlobalSound } from './appSound';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/manrope/wght.css';
import '@fontsource/noto-sans-devanagari/devanagari-400.css';
import '@fontsource/noto-sans-devanagari/devanagari-600.css';
import '@fontsource/noto-sans-devanagari/devanagari-700.css';
import './styles.css';
import './cartoon-navigation.css';

installGlobalSound();
createRoot(document.getElementById('root')!).render(<Suspense fallback={<StartupLoader message="Opening Brahmastra…"/>}><App /></Suspense>);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).catch(console.error);
  });
}
