"""Build offline editorial batches and check returned decisions. Does not publish or call an AI API."""
import argparse, collections, gzip, hashlib, json, itertools
from pathlib import Path

def canonical(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def digest(x):return hashlib.sha256(canonical(x).encode()).hexdigest()
def read(path):
    if not path:return
    with (gzip.open(path,'rt',encoding='utf8') if str(path).endswith('.gz') else open(path,encoding='utf8')) as f:
        for l in f:
            if l.strip():yield json.loads(l)
def write(path,rows):
    with open(path,'w',encoding='utf8') as f:
        for r in rows:f.write(canonical(r)+'\n')
CHECKS=('answerCorrect','unambiguous','formatCorrect','levelAppropriate','feedbackCorrect','original','scopeCorrect','naturalLanguage','noAnswerLeak')
def inputs(args):
    proposals={p['id']:p for p in read(args.vocabulary)}
    replacements={p['id']:p for p in read(args.replacements)}
    near={}
    for x in read(args.comparisons):
        q=x['question'];c=x['closest_same_skill_format']
        near[q['id']]={'issue':'lexical_similarity','closest':c,'score':x['token_jaccard'],'same_answer':x['same_answer']}
    rows=[];groups=collections.defaultdict(list);ids=set()
    for fn in [args.en,args.hi]:
        for src in read(fn):
            r={k:src[k] for k in ('id','language','level_number','question','solution')}
            q=r['question'];rid=r['id'];assert rid not in ids;ids.add(rid)
            flags=[]
            core=src.get('provenance',{}).get('core')
            if core:groups[(r['language'],q['skill'],q['format'],core)].append(rid)
            if rid in near:flags.append(near[rid])
            if rid in proposals and rid not in replacements:
                p=proposals[rid];assert p['reviewed'] is False and hashlib.sha256(q['prompt'].encode()).hexdigest()==p['original_prompt_sha256']
                r['question']={**q,'prompt':p['proposed_prompt'],**({'options':p['proposed_options']} if 'proposed_options' in p else {})}
                flags.append({'issue':'candidate_vocabulary_correction','warning':p.get('review_warning','Check context and original explanatory feedback.')})
            if rid in replacements:
                p=replacements[rid];assert p['reviewed'] is False and digest({'question':r['question'],'solution':r['solution']})==p['original_content_sha256']
                assert (r['language'],r['level_number'],q['skill'],q['format'])==(p['language'],p['level_number'],p['proposed_question']['skill'],p['proposed_question']['format'])
                r['question']=p['proposed_question'];r['solution']=p['proposed_solution']
                flags.append({'issue':'candidate_full_replacement'})
            rows.append({**r,'content_sha256':digest({'question':r['question'],'solution':r['solution']}),'flags':flags})
    assert len(rows)==62000 and collections.Counter(r['language'] for r in rows)=={'en':31000,'hi':31000}
    byid={r['id']:r for r in rows}
    core_groups=[]
    for k,g in groups.items():
        if len(g)<=1:continue
        core_groups.append({'language':k[0],'skill':k[1],'format':k[2],'core':k[3],'ids':g,'status':'pending_editorial_review'})
        for rid in g:
            byid[rid]['flags'].append({'issue':'same_skill_format_source_core','peers':[{'id':x,'prompt':byid[x]['question']['prompt'],'answer':byid[x]['solution']['value']} for x in g if x!=rid]})
    write(args.out/'same-core-review.jsonl',core_groups)
    counts=collections.Counter((r['language'],r['level_number']) for r in rows)
    assert all(counts[l,n]==[40,50,60,70,90][(n-1)//100] for l in ['en','hi'] for n in range(1,501))
    ordered=sorted(rows,key=lambda r:(not bool(r['flags']),r['language'],r['level_number'],r['question']['skill'],r['question']['format'],r['id']))
    batches=[]
    for _,grp in itertools.groupby(ordered,key=lambda r:(not bool(r['flags']),r['language'],r['level_number'])):
        g=list(grp)
        for i in range(0,len(g),args.size):
            items=g[i:i+args.size]
            batch={'id':digest([r['id']+'|'+r['content_sha256'] for r in items]),'items':items}
            batches.append(batch)
    write(args.out/'review-packets.jsonl',batches)
    write(args.out/'manifest.jsonl',({'id':r['id'],'language':r['language'],'level_number':r['level_number'],'content_sha256':r['content_sha256'],'flags':len(r['flags']),'batch_id':b['id']} for b in batches for r in b['items']))
    print(canonical({'items':len(rows),'batches':len(batches),'flagged_unique':sum(bool(r['flags']) for r in rows),'same_core_groups':len(core_groups),'same_core_items':sum(len(g['ids']) for g in core_groups),'approved':0}))
def verify(args):
    manifest={r['id']:r for r in read(args.manifest)};assert len(manifest)==62000
    seen=set();accepted=set();semantic=set();errors=[];statuses=collections.Counter()
    for v in read(args.decisions):
        rid=v.get('id');m=manifest.get(rid)
        if not m or rid in seen:errors.append({'id':rid,'error':'unknown_or_duplicate_id'});continue
        seen.add(rid)
        if v.get('content_sha256')!=m['content_sha256'] or v.get('batch_id')!=m['batch_id']:errors.append({'id':rid,'error':'stale_or_wrong_batch'});continue
        if not isinstance(v.get('reviewer'),str) or not v['reviewer'].strip() or not isinstance(v.get('method'),str) or not v['method'].strip() or not isinstance(v.get('rationale'),str) or len(v['rationale'].strip())<20 or not isinstance(v.get('independentAnswer'),str) or not v['independentAnswer'].strip():errors.append({'id':rid,'error':'missing_review_evidence'});continue
        if any(type(v.get(k)) is not bool for k in CHECKS):errors.append({'id':rid,'error':'incomplete_checklist'});continue
        status=v.get('status')
        if status not in ('approve','revise','reject'):errors.append({'id':rid,'error':'unknown_status'});continue
        if status=='approve':
            key=v.get('semanticKey','')
            if not all(v[k] for k in CHECKS) or not isinstance(key,str) or not 15<=len(key.strip())<=280 or (m['flags'] and not str(v.get('flagDisposition','')).strip()):errors.append({'id':rid,'error':'approval_requirements_failed'});continue
            sk=(m['language'],' '.join(key.lower().split()))
            if sk in semantic:errors.append({'id':rid,'error':'duplicate_semantic_key'});continue
            semantic.add(sk);accepted.add(rid)
        statuses[status]+=1
    print(canonical({'manifest':len(manifest),'valid_decisions':sum(statuses.values()),'statuses':dict(statuses),'approved_evidence':len(accepted),'missing_decisions':len(manifest)-len(seen),'errors':len(errors),'first_errors':errors[:20],'complete':len(accepted)==62000 and not errors,'published':0}))
    if errors or len(accepted)!=62000:raise SystemExit(1)
if __name__=='__main__':
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest='cmd',required=True)
    b=sub.add_parser('build')
    for k in ['en','hi','vocabulary','replacements','comparisons','out']:b.add_argument('--'+k,type=Path,required=True)
    b.add_argument('--size',type=int,default=12)
    v=sub.add_parser('verify');v.add_argument('--manifest',type=Path,required=True);v.add_argument('--decisions',type=Path,required=True)
    args=p.parse_args()
    if args.cmd=='build':
        assert 1<=args.size<=20;args.out.mkdir(parents=True,exist_ok=True);inputs(args)
    else:verify(args)
