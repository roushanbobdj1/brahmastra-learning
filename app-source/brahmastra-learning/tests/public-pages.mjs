import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { guides } from '../scripts/learning-guides.mjs';

const origin = 'https://webbuildix.online';
const read = file => readFile('dist/' + file, 'utf8');
const sitemap = await read('sitemap.xml');
const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
const expected = ['/', '/learn/', ...guides.map(g => '/learn/'+g.slug+'/')];
assert.deepEqual(urls,expected.map(p=>origin+p));
assert((await read('robots.txt')).includes('Sitemap: '+origin+'/sitemap.xml'));
const titles = new Set(), descriptions = new Set();
for (const path of expected) {
  const html = await read(path.slice(1)+'index.html');
  assert(html.includes('rel="canonical" href="'+origin+path+'"'));
  titles.add(html.match(/<title>(.+?)<\/title>/)[1]);
  descriptions.add(html.match(/name="description" content="([^"]+)"/)[1]);
  const schema = JSON.parse(html.match(/type="application\/ld\+json">(.+?)<\/script>/)[1]);
  assert.equal(schema.url, origin+path);
  for(const [,link] of html.matchAll(/href="(\/learn\/[^"]*)"/g)) assert(expected.includes(link));
  if(path==='/learn/') for(const slug of expected.slice(2)) assert(html.includes('href="'+slug+'"'));
}
assert.equal(titles.size,expected.length);
assert.equal(descriptions.size,expected.length);
console.log('PASS public pages, sitemap, unique titles and descriptions, structured data and links');
