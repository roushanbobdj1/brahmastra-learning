// Capture the native prompt before asynchronous authentication finishes.
type InstallChoice = { outcome: 'accepted' | 'dismissed' };
type InstallPrompt = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<InstallChoice>;
};

const standalone = window.matchMedia('(display-mode: standalone)');
const isStandalone = () => standalone.matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

let deferredPrompt: InstallPrompt | null = null;
let installed = isStandalone();
let snapshot = { installed, success: false };
const listeners = new Set<() => void>();

function publish(success = snapshot.success) {
  snapshot = { installed, success };
  listeners.forEach(listener => listener());
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  if (!installed) deferredPrompt = event as InstallPrompt;
});

window.addEventListener('appinstalled', () => {
  if (installed) return;
  deferredPrompt = null;
  installed = true;
  publish(true);
});

// An existing installed app should not display the install button or a false
// success message every time it is opened from the device's home screen.
standalone.addEventListener('change', () => {
  if (isStandalone() && !installed) {
    installed = true;
    deferredPrompt = null;
    publish();
  }
});

export const getInstallSnapshot = () => snapshot;
export function subscribeToInstall(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function dismissInstallSuccess() { publish(false); }

export async function requestInstall(): Promise<'accepted' | 'dismissed' | 'unavailable' | 'installed'> {
  if (installed) return 'installed';
  const prompt = deferredPrompt;
  if (!prompt) return 'unavailable';
  // A browser prompt is single-use. A later beforeinstallprompt can supply a new one.
  deferredPrompt = null;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    return installed ? 'installed' : choice.outcome;
  } catch {
    return installed ? 'installed' : 'unavailable';
  }
}
