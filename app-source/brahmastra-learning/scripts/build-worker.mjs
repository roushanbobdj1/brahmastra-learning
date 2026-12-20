import { buildGuides } from './build-guides.mjs';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
  .map((entry) => entry.parentPath.replace(/^dist\/?/, '') + (entry.parentPath === 'dist' ? '' : '/') + entry.name)
  .sort();
const hash = createHash('sha256');
const template = await readFile('scripts/service-worker.js', 'utf8');
hash.update(template);
for (const file of files) hash.update(await readFile('dist/' + file));
await writeFile('dist/sw.js', template
  .replace('__BUILD_ID__', hash.digest('hex').slice(0, 14))
  .replace('__APP_FILES__', JSON.stringify(files)));

// Public guides are independent of the installed app's offline cache.
await buildGuides();
