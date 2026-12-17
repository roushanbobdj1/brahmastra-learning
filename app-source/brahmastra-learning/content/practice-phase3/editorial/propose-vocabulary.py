"""Propose explicit answer-leak repairs. No review flags, approvals, or auto publication."""
import argparse,collections as C,hashlib,json,re,unicodedata as U
from pathlib import Path

def norm(s):
    return ' '.join(''.join('#' if c.isdecimal() else ' ' if U.category(c)[0] in 'PS' else c for c in U.normalize('NFKC',s).lower()).split())
def visible(ans,prompt):
    return bool(norm(ans)) and ' '+norm(ans)+' ' in ' '+norm(prompt)+' '
def key(r,prompt):
    return r['language'],norm(prompt+' '+r['question'].get('passage',''))
def sha(s): return hashlib.sha256(s.encode()).hexdigest()
def lines(path): return [json.loads(line) for line in path.open(encoding='utf8') if line.strip()]
def candidates(r):
    q=r['question'];prompt=q['prompt'];a=r['solution']['value'];out=[]
    if r['language']=='en':
        if ' The grammar example for this level is ' in prompt:
            clean=prompt.split(' The grammar example for this level is ',1)[0]
            out.append((clean,'Remove answer-bearing grammar example.'))
            # A contextual cue from the existing independently authored scene,
            # rather than a numbering suffix or an unrelated grammar statement.
            cue=q.get('note','').split(' The action verb means ',1)[0].strip()
            if cue and len(cue)<250 and not visible(a,cue):
                out.append((cue+' '+clean,'Retain the scene context without the answer-bearing example.'))
        return out
    if ' व्याकरण का उदाहरण:' in prompt:
        clean=prompt.split(' व्याकरण का उदाहरण:',1)[0]
        out.append((clean,'Remove answer-bearing grammar example.'))
    m=re.search(r'यहाँ\s+“([^”]+)”\s+का उचित अर्थ क्या है\?',prompt)
    if m:
        word=m.group(1)
        # Prefer a real source example containing the tested word and no answer.
        for example in q.get('examples',[]):
            if visible(word,example) and not visible(a,example):
                out.append((example.rstrip('।')+'। इस उदाहरण में “'+word+'” का उचित अर्थ क्या है?','Use a source example containing the target word without displaying its definition.'))
        # Do not remove all context for polysemous words: these require an editor.
        # The source includes several unambiguous lexical categories where a
        # direct definition prompt is meaningful, but still needs editorial review.
        if re.match(r'^(भाववाचक संज्ञा|संधि|समास|उपसर्ग|प्रत्यय|पर्यायवाची|कार्यालय|पारिभाषिक)',q.get('skill','')):
            out.append(('“'+word+'” शब्द का उपयुक्त अर्थ चुनिए।','Constrained vocabulary definition; confirm word sense and distractors.'))
    return out
def main():
    p=argparse.ArgumentParser();p.add_argument('english',type=Path);p.add_argument('hindi',type=Path);p.add_argument('previous',type=Path);p.add_argument('out',type=Path);args=p.parse_args()
    rows=lines(args.english)+lines(args.hindi);assert len(rows)==62000
    previous={x['id']:x for x in lines(args.previous)}
    manual=dict(l.split('\t',1) for l in Path(__file__).with_name('manual-contexts.tsv').read_text().splitlines())
    taken={key(r,r['question']['prompt']):r['id'] for r in rows};assert len(taken)==len(rows)
    changes=[];unresolved=[];n=C.Counter();near=C.Counter()
    for r in rows:
        q=r['question'];a=r['solution']['value'];lang=r['language'];before=q['prompt']
        if r.get('provenance',{}).get('near_similarity_flag'):
            near[lang]+=1
        if q['format']!='vocabulary' or not isinstance(a,str) or not visible(a,before):continue
        n[lang]+=1
        options=[]
        old=previous.get(r['id'])
        if old and old['original_prompt_sha256']==sha(before):
            options.append((old['proposed_prompt'],'Previously authored contextual correction; existing editorial warning retained.'))
        options.extend(candidates(r))
        if r['id'] in manual: options.append((manual[r['id']], 'New contextual prompt authored for unresolved item; confirm sense and distractors.'))
        accepted=None
        for prompt,reason in options:
            if not 12<=len(prompt)<=1000 or visible(a,prompt):continue
            k=key(r,prompt)
            if k in taken and taken[k]!=r['id']:continue
            # Preserve source prompt immutable; explicitly pin a proposal.
            taken[k]=r['id']
            accepted={'id':r['id'],'language':lang,'level_number':r['level_number'],'format':'vocabulary',
                'original_prompt_sha256':sha(before),'proposed_prompt':prompt,'reason':reason,
                'review_status':'pending_editorial_review','reviewed':False}
            if old and old.get('review_warning'):accepted['review_warning']=old['review_warning']
            if r['id']=='phase2-hi-328ae7880aa530276c1d7e44':
                accepted['proposed_options']=['पर्वतों के स्वामी' if x=='देवों के स्वामी' else x for x in q['options']]
                accepted['review_warning']='Existing distractor is synonymous with the key; proposed distractor repair requires approval.'
            if r['id']=='phase2-hi-eee12d8205e58280b3a9fe9a':
                accepted['proposed_options']=['स्वाद रहित' if x=='दोष रहित' else x for x in q['options']]
                accepted['review_warning']='Context selects the clean-water sense; avoid a near-synonymous distractor.'
            if r['id']=='phase3-hi-bb03845900a6a8ab739ada77':
                accepted['review_warning']='Key uses a verb phrase for a noun; editor should align key, options and explanatory feedback.'
            changes.append(accepted);break
        if not accepted:
            unresolved.append({'id':r['id'],'language':lang,'level_number':r['level_number'],'original_prompt_sha256':sha(before),'issue':'answer_visible_no_safe_unique_rewrite','review_status':'pending_editorial_review'})
    args.out.mkdir(parents=True,exist_ok=True)
    for file,data in [('vocabulary-proposals.jsonl',changes),('vocabulary-unresolved.jsonl',unresolved)]:
        (args.out/file).write_text(''.join(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n' for x in data))
    report={'selected':len(rows),'visible_by_language':dict(n),'proposed_by_language':dict(C.Counter(x['language'] for x in changes)),
        'unresolved_by_language':dict(C.Counter(x['language'] for x in unresolved)),'similarity_flags_by_language':dict(near),
        'approved':0,'published':0,'limitations':'Candidate rewrites only; semantic accuracy, lexical sense, distractor quality, actual difficulty and near-duplicate disposition require editorial review.'}
    assert len(changes)+len(unresolved)==sum(n.values())
    (args.out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False))
if __name__=='__main__':main()
