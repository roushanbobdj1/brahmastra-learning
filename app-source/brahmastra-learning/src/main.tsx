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

function AppUpdate() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (import.meta.env.PROD) watchAppUpdates(setAvailable);
  }, []);
  if (!available) return null;
  return <aside role="status" style={{position:'fixed',top:'max(12px, env(safe-area-inset-top))',left:'50%',transform:'translateX(-50%)',zIndex:10000,display:'flex',gap:8,background:'white',borderRadius:16,padding:8,boxShadow:'0 3px 16px #0003'}}>
    <button className="button primary" onClick={refreshApp}>Update app · अपडेट करें</button>
    <button className="button outline" onClick={() => setAvailable(false)}>Later</button>
  </aside>;
}

installGlobalSound();
createRoot(document.getElementById('root')!).render(<><AppUpdate/><Suspense fallback={<StartupLoader message="Opening Brahmastra…"/>}><App /></Suspense></>);
