"""Read-only independent draft-bank screening. Never marks content approved."""
import argparse, collections as C, gzip, hashlib, itertools, json, pathlib as P, re, subprocess, tempfile, unicodedata as U

MIX = {'mcq':4,'fill':3,'find_mistake':2,'correction':2,'arrangement':2,'vocabulary':2,'matching':1,'transformation':1,'reading':2,'sentence_creation':1}
FIELDS = ['skill','explanation','rule','rule_usage','method','common_mistake','trick','note']
def norm(s):
    return ' '.join(''.join('#' if c.isdecimal() else ' ' if U.category(c)[0] in 'PS' else c for c in U.normalize('NFKC',s).casefold()).split())
def digest(b): return hashlib.sha256(b).hexdigest()
def load_bank(root):
    result=[]; lessons={}; hashes=0
    for lang,name in [('en','english'),('hi','hindi')]:
        directory=root/'content'/name/'coverage'/'drafts'
        meta=json.loads((directory/'manifest.json').read_text())
        for entry in [meta['level_lessons'],*meta['shards']]:
            compressed=(directory/entry['file']).read_bytes(); raw=gzip.decompress(compressed)
            assert digest(compressed)==entry['gzip_sha256'], entry['file']
            assert digest(raw)==entry['uncompressed_sha256'], entry['file']
            hashes+=2
            if entry is meta['level_lessons']:
                lessons[lang]=json.loads(raw); assert len(lessons[lang])==entry['count']==500
            else:
                rows=[json.loads(line) for line in raw.splitlines()]
                assert len(rows)==entry['count'] and all(r['language']==lang and entry['start_level']<=r['level_number']<=entry['end_level'] for r in rows)
                result.extend(rows)
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run(['node',str(root/'content/english/build-bank.mjs'),folder],check=True,stdout=subprocess.DEVNULL)
        rows=json.loads((P.Path(folder)/'english-draft-bank.json').read_text()); assert len(rows)==180
        result.extend(rows)
    return result,lessons,hashes

def screen(rows,lessons,hashes):
    issues=[]; counts=C.Counter(); groups=C.defaultdict(list); ids=set(); prompts={}; seen_formats=C.Counter(); coverage=C.defaultdict(set)
    def flag(r,kind,detail=''):
        issues.append({'id':r['id'],'language':r['language'],'level':r['level_number'],'format':r['question']['format'],'kind':kind,'detail':detail})
    for r in rows:
        q,s=r['question'],r['solution']; lang,level,fmt=r['language'],r['level_number'],q['format']
        counts[lang]+=1;seen_formats[lang,level,fmt]+=1;coverage[lang,level].add(q.get('skill'))
        assert r['reviewed'] is False, r['id']
        if r['id'] in ids: flag(r,'duplicate_id')
        ids.add(r['id'])
        if q['language']!=lang or q['skill'] not in lessons[lang][str(level)]['scope']: flag(r,'scope_mismatch',q.get('skill'))
        if q['type']!=s['type'] or fmt not in MIX or not 12<=len(q['prompt'])<=1000 or any(not isinstance(q.get(f),str) or not q[f].strip() for f in FIELDS) or len(q.get('examples',[]))!=2: flag(r,'invalid_structure')
        t=q['type']; v=s['value']
        if t=='mcq':
            opts=q.get('options',[])
            if len(opts)!=4 or len(set(opts))!=4 or v not in opts: flag(r,'invalid_choices')
        elif t=='fill':
            if not isinstance(v,str) or v not in s.get('variants',[]):flag(r,'invalid_fill')
        elif t=='arrangement':
            if sorted(v)!=sorted(q.get('tiles',[])) or len(v)<3:flag(r,'invalid_arrangement')
        elif t=='matching':
            if set(v)!=set(q.get('left',[])) or set(v.values())!=set(q.get('right',[])) or len(v)<3:flag(r,'invalid_matching')
        else:flag(r,'invalid_type')
        if fmt=='reading' and len(q.get('passage',''))<30:flag(r,'short_reading')
        prompt=norm(q['prompt']+' '+q.get('passage','')); key=(lang,prompt)
        if key in prompts:flag(r,'exact_normalized_duplicate',prompts[key])
        else:prompts[key]=r['id']
        # Answer included in a definition question can be intentional scaffolding.
        # It is a candidate requiring editorial decision, not proof of an error.
        ans=norm(v) if isinstance(v,str) else ''
        if fmt=='vocabulary' and ans and (' '+ans+' ') in (' '+norm(q['prompt'])+' '):
            flag(r,'vocabulary_answer_visible',str(v))
        groups[lang,q['skill'],fmt].append((r,set(prompt.split())))
    pairs=0; near=0
    for group in groups.values():
        for (a,x),(b,y) in itertools.combinations(group,2):
            pairs+=1
            if x and y and len(x&y)/len(x|y)>=.85:
                near+=1;flag(b,'near_lexical_candidate',a['id'])
    capacities={}; scope_missing={}
    for lang in counts:
        caps=C.Counter(); missing=0
        for level in range(1,501):
            cap=min(seen_formats[lang,level,f]//n for f,n in MIX.items());caps[cap]+=1
            missing+=len(set(lessons[lang][str(level)]['scope'])-coverage[lang,level])
        capacities[lang]=dict(sorted(caps.items()));scope_missing[lang]=missing
    return {'questions':dict(counts),'total':len(rows),'snapshot_hash_checks':hashes,'distinct_ids':len(ids),'distinct_language_normalized_prompts':len(prompts),'format_capacity_levels':capacities,'missing_scope_topic_slots':scope_missing,'same_topic_format_lexical_pairs':pairs,'near_pairs_at_0.85':near,'flags':dict(C.Counter(x['kind'] for x in issues)),'flagged_unique_questions':len({x['id'] for x in issues}),'flags_by_language':{l:dict(C.Counter(x['kind'] for x in issues if x['language']==l)) for l in counts},'reviewed':0,'published':0},issues

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('root',type=P.Path);p.add_argument('--issues',type=P.Path,required=True);args=p.parse_args()
    rows,lessons,hashes=load_bank(args.root.resolve())
    report,issues=screen(rows,lessons,hashes)
    args.issues.write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in issues))
    print(json.dumps(report,ensure_ascii=False,indent=2))
