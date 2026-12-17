"""Prioritize all near-lexical pairs for independent human editorial disposition."""
import argparse,csv,json,pathlib as P,collections
from audit import load_bank,screen,norm

def make_queue(root):
    rows,lessons,hashes=load_bank(root)
    _,flags=screen(rows,lessons,hashes)
    idx={r['id']:r for r in rows}
    result=[]
    for f in flags:
        if f['kind']!='near_lexical_candidate':continue
        a,b=idx[f['detail']],idx[f['id']]
        def answer(r):return norm(json.dumps(r['solution']['value'],ensure_ascii=False,sort_keys=True))
        def tokens(r):
            q=r['question']
            return set(norm(q['prompt']+' '+q.get('passage','')).split())
        aa,bb=tokens(a),tokens(b);similarity=len(aa&bb)/len(aa|bb)
        same=answer(a)==answer(b)
        # Different responses do not establish semantic novelty. Same responses
        # do not establish duplicates (different teaching examples can be valid).
        result.append({'first_id':a['id'],'second_id':b['id'],'language':b['language'],
                       'first_level':a['level_number'],'second_level':b['level_number'],
                       'format':b['question']['format'],'topic':b['question']['skill'],
                       'jaccard':f'{similarity:.6f}','same_normalized_answer':str(same).lower(),
                       'priority':'high' if same else 'standard','editorial_disposition':'pending'})
    return sorted(result,key=lambda x:(x['priority']!='high',x['language'],x['first_level'],x['second_level'],x['first_id'],x['second_id']))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('root',type=P.Path);p.add_argument('--output',type=P.Path,required=True);args=p.parse_args()
    result=make_queue(args.root.resolve());assert result
    with args.output.open('w',encoding='utf-8',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(result[0]),delimiter='\t',lineterminator='\n');writer.writeheader();writer.writerows(result)
    print(json.dumps({'pairs':len(result),'priority':dict(collections.Counter(r['priority'] for r in result)),'independently_disposed':0}))
