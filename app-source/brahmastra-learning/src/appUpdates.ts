// The installed window can outlive several deployments. Compare its entry
// bundle with the active worker without interrupting answers or offline work.
export function watchAppUpdates(onChange: (available: boolean) => void) {
  if (!('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;
  const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
  const compare = () => {
    if (entry) workers.controller?.postMessage({type: 'CHECK_APP_ENTRY', entry});
  };
  workers.addEventListener('message', event => {
    if (event.source === workers.controller && event.data?.type === 'APP_ENTRY_STATUS') {
      onChange(event.data.current === false);
    }
  });
  workers.addEventListener('controllerchange', compare);
  compare();

  let lastCheck = 0;
  const register = async () => {
    const registration = await workers.register(new URL('sw.js', document.baseURI), {
      updateViaCache: 'none',
    });
    compare();
    const resume = () => {
      if (document.hidden || !navigator.onLine) return;
      compare();
      if (Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      void registration.update().catch(() => { lastCheck = 0; });
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('online', resume);
    resume();
  };
  void register().catch(console.error);
}

export function refreshApp() {
  const url = new URL(window.location.href);
  url.searchParams.set('update', String(Date.now()));
  window.location.replace(url.href);
}
