import { createRoot } from 'react-dom/client';
import { refreshApp, watchAppUpdates } from './appUpdates';
import { Suspense, useEffect, useState } from 'react';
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
import './app-update.css';

function AppUpdate() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (import.meta.env.PROD) watchAppUpdates(setAvailable);
  }, []);
  if (!available) return null;
  return <aside className="app-update" aria-labelledby="update-title">
    <div id="update-title" role="status">
      <svg aria-hidden="true" width="36" height="36" viewBox="0 0 36 36" fill="none">
        <rect width="36" height="36" rx="12" fill="#ebe6ff"/>
        <path d="M18 22V10m-5 5 5-5 5 5M10 21v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
          stroke="#5633cb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="m28 3 1.3 3.7L33 8l-3.7 1.3L28 13l-1.3-3.7L23 8l3.7-1.3Z" fill="#ffad18"/>
      </svg>
      <span lang="en">Update available</span>
      <span lang="hi">नया अपडेट उपलब्ध है</span>
    </div>
    <button type="button" onClick={() => setAvailable(false)}>
      <span lang="en">Later</span>
      <span lang="hi">बाद में</span>
    </button>
    <button type="button" className="update-now" onClick={refreshApp}>
      <span lang="en">Update app</span>
      <span lang="hi">अपडेट करें</span>
    </button>
  </aside>;
}

installGlobalSound();
createRoot(document.getElementById('root')!).render(<><AppUpdate/><Suspense fallback={<StartupLoader message="Opening Brahmastra…"/>}><App /></Suspense></>);
