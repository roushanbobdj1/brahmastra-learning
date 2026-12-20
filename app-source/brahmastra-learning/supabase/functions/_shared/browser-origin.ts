// Keep the legacy Pages redirect working during the custom-domain migration.
// This check is for browsers only. Each handler authenticates requests separately.
export function allowsBrowserOrigin(origin: string | null, configured: string) {
  const app = configured.trim().replace(/\/+$/, '');
  return !!origin && origin !== 'null' && (origin === app ||
    (app === 'https://roushanbobdj1.github.io' && origin === 'https://webbuildix.online'));
}
