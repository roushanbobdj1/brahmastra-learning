export type NewsEvidence = { fact: string; url: string; title?: string; dateBasis?: 'publication'; publishedOn?: string };

function text(xml: string) {
  return xml.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(_,raw: string) => {
      const n=raw[0].toLowerCase()==='x' ? parseInt(raw.slice(1),16) : Number(raw);
      return n>0 && n<=0x10ffff ? String.fromCodePoint(n) : '';
    }).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'")
    .replace(/&amp;/g,'&').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
}
function tag(xml: string,name: string) { return xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`,'i'))?.[1] ?? ''; }

// Dates are publisher-reported publication dates. Never imply they are event dates.
export function parseNewsFeed(xml: string, day: string, publisher: string): NewsEvidence[] {
  if (xml.length>300000 || /<!DOCTYPE|<!ENTITY/i.test(xml)) return [];
  const earliest=new Date(Date.parse(day)-7*86400000).toISOString().slice(0,10);
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].flatMap(([,item])=>{
    const title=text(tag(item,'title')); const description=text(tag(item,'description'));
    const timestamp=Date.parse(text(tag(item,'pubDate')));
    if (!Number.isFinite(timestamp) || title.length<12 || description.length<20) return [];
    const publishedOn=new Date(timestamp).toISOString().slice(0,10);
    if (publishedOn<earliest || publishedOn>day) return [];
    // Prefer stable educational reports over developing casualty/accusation headlines.
    if (/\b(killed|dead|death|dies|died|homicide|crash|feared|alleged|rape|murder|suicide|attack|war|victim|explosion|sexual|arrest)\b/i.test(title+' '+description)) return [];
    let url: URL;
    try { url=new URL(text(tag(item,'link'))); } catch { return []; }
    const host=url.hostname.toLowerCase();
    if (url.protocol!=='https:' || !['bbc.co.uk','bbc.com','pib.gov.in','thehindu.com','indianexpress.com','nasa.gov','news.un.org'].some(domain=>host===domain || host.endsWith('.'+domain))) return [];
    url.hash='';
    for (const key of ['at_medium','at_campaign','utm_source','utm_medium','utm_campaign']) url.searchParams.delete(key);
    return [{ fact:`${publisher} published this report on ${publishedOn}: ${title}. ${description.slice(0,700)} Publication date only; do not infer the event occurred on that date.`,
      url:url.href,title:`${publisher}: ${title.slice(0,140)}`,dateBasis:'publication' as const,publishedOn }];
  }).slice(0,8);
}

export async function fetchNewsEvidence(day: string,fetcher: typeof fetch=fetch): Promise<NewsEvidence[]> {
  const sources=[
    ['https://www.thehindu.com/business/feeder/default.rss','The Hindu'],
    ['https://www.thehindu.com/sci-tech/feeder/default.rss','The Hindu'],
    ['https://feeds.bbci.co.uk/news/world/asia/india/rss.xml','BBC News'],
    ['https://www.nasa.gov/feed/','NASA'],
    ['https://news.un.org/feed/subscribe/en/news/all/rss.xml','UN News'],
    ['https://feeds.bbci.co.uk/news/science_and_environment/rss.xml','BBC News'],
    ['https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1','Press Information Bureau'],
  ];
  const results=await Promise.allSettled(sources.map(async ([url,publisher])=>{
    const response=await fetcher(url,{signal:AbortSignal.timeout(8000),headers:{Accept:'application/rss+xml, application/xml, text/xml'}});
    if (!response.ok) return [];
    return parseNewsFeed(await response.text(),day,publisher);
  }));
  const seen=new Set<string>();
  const groups=results.map(r=>r.status==='fulfilled' ? r.value : []);
  const mixed=Array.from({length:8},(_,index)=>groups.flatMap(group=>group[index] ? [group[index]] : [])).flat();
  return mixed.filter(item=>{
    if (seen.has(item.url)) return false; seen.add(item.url); return true;
  }).slice(0,30);
}
