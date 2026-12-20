import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CheckCircle2, Download } from 'lucide-react';
import { dismissInstallSuccess, getInstallSnapshot, requestInstall, subscribeToInstall } from './pwaInstall';

function manualInstructions(hindi: boolean) {
  const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (hindi) return appleMobile ? "Safari में शेयर दबाएँ, फिर होम स्क्रीन पर जोड़ें चुनें।" : "Chrome या Edge के मेन्यू में ऐप इंस्टॉल करें या होम स्क्रीन पर जोड़ें चुनें।";
  return appleMobile
    ? 'Open Brahmastra in Safari, tap Share, then Add to Home Screen and Add.'
    : 'Open this page in Chrome or Edge. In the browser menu, choose Install app or Add to Home screen if available.';
}

export function LoginInstall({ dashboard = false, hindi = false } = {}) {
  const label = hindi ? 'ऐप इंस्टॉल करें' : dashboard ? 'Install app' : 'Install Brahmastra';
  const { installed, success } = useSyncExternalStore(subscribeToInstall, getInstallSnapshot);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const showDialog = success || (help && !installed);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (showDialog && dialog && !dialog.open) dialog.showModal();
    // Close on a display-mode change that confirms the app is already running.
    if (!showDialog && dialog?.open) dialog.close();
  }, [showDialog]);

  async function install() {
    if (busy || installed) return;
    setNotice('');
    setBusy(true);
    try {
      const result = await requestInstall();
      if (result === 'unavailable') setHelp(true);
      if (result === 'accepted') setNotice(hindi ? 'अपने फ़ोन की होम स्क्रीन देखें।' : 'Installation requested. Check your home screen or app launcher.');
      // Only appinstalled triggers the success popup; accepting the prompt is
      // not proof that installation has completed.
    } finally {
      setBusy(false);
    }
  }
  function closeDialog() {
    setHelp(false);
    if (success) dismissInstallSuccess();
  }

  return <>
    {!installed && <div className={dashboard ? 'auth-install dash-install' : 'auth-install'}>
      <button type="button" className="auth-install-button" onClick={() => void install()} disabled={busy}>
        <Download size={19} aria-hidden="true"/> {busy ? (hindi ? 'खुल रहा है…' : 'Opening install…') : label}
      </button>
      {notice && <p role="status">{notice}</p>}
    </div>}
    <dialog ref={dialogRef} className="auth-install-dialog" aria-labelledby="auth-install-title" aria-describedby="auth-install-description" onClose={closeDialog}>
      <span className={'auth-install-icon'+(success?' is-success':'')}>{success ? <CheckCircle2 size={32} aria-hidden="true"/> : <Download size={30} aria-hidden="true"/>}</span>
      <h2 id="auth-install-title">{success ? (hindi ? 'ऐप इंस्टॉल हो गया!' : 'Brahmastra installed successfully!') : label}</h2>
      <p id="auth-install-description">{success && hindi ? 'ऐप होम स्क्रीन से खोलें।' : success ? 'Brahmastra has been installed. Open it from your home screen or app launcher.' : manualInstructions(hindi)}</p>
      <button type="button" className="auth-install-ok" onClick={() => dialogRef.current?.close()}>{hindi ? 'ठीक है' : success ? 'OK' : 'Got it'}</button>
    </dialog>
  </>;
}
