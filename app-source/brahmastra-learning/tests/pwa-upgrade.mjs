import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const scope = 'https://example.test/app/';
const prefix = 'brahmastra-' + scope;
const old = prefix + 'a'.repeat(14);
const previous = prefix + 'b'.repeat(14);
const current = prefix + 'c'.repeat(14);
const other = prefix + 'nested/' + 'd'.repeat(14);
const chunk = scope + 'assets/LevelPathPractice-B_123456.js';
const stores = new Map([[old, new Map()], [previous, new Map([[chunk, 'practice']])], [other, new Map()]]);
const listeners = {};
let online = true;
const caches = {
  keys: async () => [...stores.keys()],
  delete: async key => stores.delete(key),
  match: async (req, options) => stores.get(options.cacheName)?.get(req.url),
  open: async key => {
    if (!stores.has(key)) stores.set(key, new Map());
    return {
      addAll(requests) {
        for (const req of requests) stores.get(key).set(req.url ?? req, 'new');
      },
      match: async req => stores.get(key).get(req.url ?? req)
    };
  }
};
const template = await readFile('scripts/service-worker.js', 'utf8');
vm.runInNewContext(template.replace('__BUILD_ID__', 'c'.repeat(14)), {
  self: {registration:{scope}, clients:{claim(){}}, skipWaiting(){},
    addEventListener(name, callback){listeners[name] = callback;}},
  URL, Request, Response, caches,
  __APP_FILES__: ['index.html','assets/LevelPathPractice-C_123456.js'],
  fetch: async (req, options) => {
    if (!online) throw Error('offline');
    return {ok:true, cache:options?.cache};
  }
});
async function lifecycle(name) {
  let promise;
  listeners[name]({waitUntil(p){promise = p;}});
  await promise;
}
function request(url, mode, method = 'GET') {
  let result;
  listeners.fetch({request:{url, method, mode}, respondWith(p){result = p;}});
  return result;
}
await lifecycle('install');
await lifecycle('activate');
assert.equal(await request(chunk), 'practice');
assert.deepEqual([...stores.keys()], [previous, other, current]);
assert.equal(await request(scope + 'assets/LevelPathPractice-C_123456.js'), 'new');
assert.equal((await request(scope, 'navigate')).cache, 'no-cache');
assert.equal(request(scope + 'api/questions'), undefined);
assert.equal(request(chunk, 'cors', 'POST'), undefined);
assert.equal(request('https://other.test/assets/app-12345678.js'), undefined);
online = false;
assert.equal(await request(scope, 'navigate'), 'new');
assert.equal(await request(chunk), 'practice');
console.log('PASS installed Practice upgrade');

const {watchAppUpdates, refreshApp} = await import('../src/appUpdates.ts');
const page = new EventTarget();
let replaced;
page.location = {href: scope + '?lang=hi#practice', replace: href => { replaced = href; }};
const doc = Object.assign(new EventTarget(), {
  baseURI: scope, hidden: true, querySelector: () => ({src: chunk}),
});
let updates = 0;
const workers = Object.assign(new EventTarget(), {
  register: async (url, options) => {
    assert.equal(url.href, scope + 'sw.js');
    assert.equal(options.updateViaCache, 'none');
    return {update: async () => { updates++; }};
  },
});
workers.controller = {postMessage(data) {
  listeners.message({data, source: {postMessage(response) {
    workers.dispatchEvent(Object.assign(new Event('message'), {data:response, source:workers.controller}));
  }}});
}};
const nav = {serviceWorker:workers, onLine:false};
Object.defineProperty(globalThis, 'navigator', {value:nav, configurable:true});
Object.assign(globalThis, {document:doc, window:page});
let available;
watchAppUpdates(value => { available = value; });
await new Promise(resolve => setImmediate(resolve));
assert.equal(available, true);
assert.equal(updates, 0);
doc.hidden = false;
doc.dispatchEvent(new Event('visibilitychange'));
assert.equal(updates, 0);
nav.onLine = true;
page.dispatchEvent(new Event('online'));
page.dispatchEvent(new Event('pageshow'));
assert.equal(updates, 1);
assert.equal(replaced, undefined);
refreshApp();
const target = new URL(replaced);
assert.equal(target.hash, '#practice');
assert.equal(target.searchParams.get('lang'), 'hi');
assert.ok(target.searchParams.get('update'));
workers.controller.postMessage({type:'CHECK_APP_ENTRY',entry:scope + 'assets/LevelPathPractice-C_123456.js'});
assert.equal(available, false);
console.log('PASS background resume, version comparison and explicit refresh');
