"""Serialize individually authored TSV and perform offline checks. No generation or DB writes."""
import collections, hashlib, json, pathlib, re, unicodedata
BASE=pathlib.Path(__file__).parent
MIX={'mcq':4,'fill':3,'find_mistake':2,'correction':2,'arrangement':2,'vocabulary':2,'matching':1,'transformation':1,'reading':2,'sentence_creation':1}
TARGET={'mcq':5,'fill':4,'find_mistake':3,'correction':3,'arrangement':2,'vocabulary':2,'matching':1,'transformation':2,'reading':2,'sentence_creation':1}
LEVEL={'en':4,'hi':1}
TOPIC={'en':'Common and proper nouns','hi':'संज्ञा: व्यक्तिवाचक और जातिवाचक'}
def normalized(txt):
    return ' '.join(''.join('#' if c.isdecimal() else ' ' if unicodedata.category(c).startswith('P') else c for c in unicodedata.normalize('NFC',txt).lower()).split())
def rows():
    counters=collections.Counter()
    for line in (BASE/'authored.tsv').read_text().splitlines():
        lang,fmt,prompt,answer,explanation,rule,usage,method,mistake,trick,note,examples,*passage=line.split('\t')
        counters[lang]+=1
        q=dict(language=lang,format=fmt,prompt=prompt,skill=TOPIC[lang],explanation=explanation,rule=rule,rule_usage=usage,method=method,common_mistake=mistake,trick=trick,note=note,examples=examples.split('|'))
        if passage: q['passage']=passage[0]
        if fmt=='arrangement':
            value=answer.split('|'); q['tiles']=value[1:]+value[:1]; t='arrangement'
        elif fmt=='matching':
            value=dict(x.split('=>') for x in answer.split('|')); q['left']=list(value); rights=list(value.values()); q['right']=rights[1:]+rights[:1]; t='matching'
        elif fmt in ('fill','transformation','sentence_creation'):
            value=answer;t='fill'
        else:
            options=answer.split('|');value=options[0]; offset=counters[lang]%4; q['options']=options[offset:]+options[:offset];t='mcq'
        q['type']=t
        s=dict(type=t,value=value)
        if t=='fill':
            s['variants']=[value];s['case_sensitive']=lang=='en' and not (fmt=='fill' and counters[lang]==7)
        yield dict(id=f'phase2-manual-{lang}-{LEVEL[lang]:03d}-{counters[lang]:02d}',level_number=LEVEL[lang],language=lang,difficulty=LEVEL[lang],question=q,solution=s,reviewed=False)
def grade(s,response):
    if s['type']=='fill':
        clean=lambda x:' '.join(x.split()) if s['case_sensitive'] else ' '.join(x.casefold().split())
        return isinstance(response,str) and clean(response) in [clean(v) for v in s['variants']]
    return s['value']==response
def wrong(q,s):
    if s['type']=='mcq':return next(x for x in q['options'] if x!=s['value'])
    if s['type']=='arrangement':return list(reversed(s['value']))
    if s['type']=='matching':
        keys=list(s['value']); return {k:s['value'][keys[(i+1)%len(keys)]] for i,k in enumerate(keys)}
    return 'उत्तर नहीं' if q['language']=='hi' else 'not an answer'
def check(data):
    seen=set();ids=set();counts=collections.Counter()
    for row in data:
        q,s=row['question'],row['solution'];lang=row['language'];fmt=q['format'];t=q['type']
        assert row['id'] not in ids;ids.add(row['id'])
        assert row['reviewed'] is False and q['language']==lang and row['level_number']==LEVEL[lang] and row['difficulty']==LEVEL[lang] and q['skill']==TOPIC[lang]
        assert 12<=len(q['prompt'])<=1000 and fmt in MIX and t==s['type']
        for f in ['skill','explanation','rule','rule_usage','method','common_mistake','trick','note']: assert len(q[f].strip())>=3
        assert len(q['examples'])==2 and len(set(q['examples']))==2 and all(len(x)>=5 for x in q['examples'])
        if fmt=='reading': assert len(q['passage'])>=30
        key=(lang,normalized(q['prompt']+' '+q.get('passage','')));assert key not in seen;seen.add(key)
        if t=='mcq':assert len(q['options'])==len(set(q['options']))==4 and s['value'] in q['options']
        if t=='arrangement':assert len(q['tiles'])>=3 and sorted(q['tiles'])==sorted(s['value'])
        if t=='matching':assert len(q['left'])>=3 and set(q['left'])==set(s['value']) and set(q['right'])==set(s['value'].values())
        if t=='fill':assert s['value'] in s['variants'] and 'options' not in q
        assert grade(s,s['value']) and not grade(s,wrong(q,s))
        counts[lang,fmt]+=1
    by_id={r['id']:r['solution'] for r in data}
    # Classification measures noun class, not capitalisation; capitalisation tasks remain strict.
    assert grade(by_id['phase2-manual-en-004-07'], 'Common')
    assert grade(by_id['phase2-manual-en-004-07'], 'COMMON')
    assert not grade(by_id['phase2-manual-en-004-06'], 'october')
    assert not grade(by_id['phase2-manual-en-004-09'], 'cities')
    for lang in LEVEL: assert {f:counts[lang,f] for f in MIX}==TARGET
    return {'drafts':len(data),'reviewed':0,'published':0,'per_language':{lang:sum(counts[lang,f] for f in MIX) for lang in LEVEL},'local_shape_scope_metadata_checks':len(data),'local_grading_cases':2*len(data),'distinct_normalized_prompts':len(seen),'note':'Local grading is a reference simulation, not a database execution. Difficulty labels do not establish calibration.'}
if __name__=='__main__':
    data=list(rows());report=check(data)
    serialized=''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in data)
    (BASE/'drafts.jsonl').write_text(serialized)
    report['sha256']=hashlib.sha256(serialized.encode()).hexdigest()
    print(json.dumps(report,ensure_ascii=False,indent=2))
