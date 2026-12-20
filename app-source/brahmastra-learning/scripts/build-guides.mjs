import { mkdir, writeFile } from 'node:fs/promises';
import { guides } from './learning-guides.mjs';

const origin = 'https://webbuildix.online';
const esc = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const path = guide => guide ? '/learn/' + guide.slug + '/' : '/learn/';
const links = current => guides.filter(g => g !== current).map(g =>
  `<a href="${path(g)}" lang="${g.lang || 'en'}">${esc(g.title)}</a>`).join('');
const hub = {
  title:'English and Hindi learning guides',
  description:'Explore grammar, vocabulary, maths, writing and quiz practice with worked examples in English and Hindi from Brahmastra Learning.',
};
export async function buildGuides() {
  for (const guide of [null, ...guides]) {
    const {title, description} = guide || hub;
    const url = origin + path(guide);
    const hi = guide?.lang === 'hi';
    const schema = {'@context':'https://schema.org','@type':guide?'LearningResource':'CollectionPage',
      name:title,description,url,inLanguage:hi?'hi':'en',isPartOf:{'@type':'WebSite',name:'Brahmastra Learning',url:origin+'/'}};
    const body = guide ? `<p>${esc(guide.intro)}</p>
      <h2>${hi?'खुद हल करें':'Try it yourself'}</h2>
      ${guide.examples.map(([q,a],i)=>`<article><h3>${i+1}. ${esc(q)}</h3><details><summary>${hi?'जवाब देखें':'Show answer'}</summary><p>${esc(a)}</p></details></article>`).join('')}
      <a class="start" href="/#${guide.route}">${hi?'साइन इन करके अभ्यास करें':'Sign in to practise'} →</a>` :
      `<p>Choose a subject to try three examples and check your answers. No account is needed for these guides.</p>
       <p>In the app, start at Level 1 and pass one level for your daily goal. Levels 1–200 have 10 questions, levels 201–400 have 15 and levels 401–500 have 20. Score 80% to advance. When practising both languages, reach 80% in each.</p>`;
    const html = `<!doctype html><html lang="${hi?'hi':'en'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Brahmastra Learning</title>
<meta name="description" content="${esc(description)}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}"><meta property="og:type" content="website">
<meta property="og:image" content="${origin}/icon-512.png"><meta name="twitter:card" content="summary">
<link rel="icon" href="/icon-192.png"><script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f6ff;color:#282043;font:1.06rem/1.7 system-ui,sans-serif}
main{max-width:780px;margin:auto;padding:24px clamp(16px,5vw,40px) 64px}
header{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-weight:750}
a,summary{color:#5131aa;text-underline-offset:4px}h1{font-size:clamp(2rem,6vw,3rem);line-height:1.24;letter-spacing:-.02em}
h2{margin-top:2rem;font-size:1.35rem}h3{margin:0 0 6px;font-size:1.08rem}
article,nav a{background:white;border:1px solid #ded9fa;border-radius:18px;padding:18px;margin-bottom:12px}
summary{cursor:pointer;font-weight:650;padding:8px 0}details p{margin:6px 0}
.start{display:inline-block;padding:12px 22px;border-radius:15px;background:#5634ba;color:white;font-weight:700;text-decoration:none;margin-top:10px}
nav{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}nav a{margin:0;font-weight:650}
</style></head><body><main><header><a href="/">Brahmastra Learning</a>${guide?'<a href="/learn/">All guides</a>':''}</header>
<h1>${esc(title)}</h1>${body}<h2>${hi?'अन्य विषय':guide?'More subjects':'Choose a subject'}</h2>
<nav>${links(guide)}</nav></main></body></html>`;
    const dir='dist'+path(guide);
    await mkdir(dir,{recursive:true});
    await writeFile(dir+'index.html',html);
  }
  const urls=['/',path(null),...guides.map(path)];
  await writeFile('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(p=>'<url><loc>'+origin+p+'</loc></url>').join('\n')+'\n</urlset>\n');
  await writeFile('dist/robots.txt','User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n');
}
