"""Audit prompt-level matches to the actual generated 6.2 data, preserving role IDs."""
from pathlib import Path
from collections import Counter
import sys,json,argparse
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from adapt import examples, RELEASE, digest, Tokenizer
from eval.overlap import signatures

def read(p):return json.loads(p.read_text(encoding='utf8'))
def lines(p):return [json.loads(x) for x in p.read_text(encoding='utf8').splitlines()]

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('run',type=Path)
    parser.add_argument('--writer',type=Path,default=HERE)
    args=parser.parse_args()
    writer=read(args.writer/'writer.json')
    assert writer['sha256']==digest(args.writer/'recall.bin')
    for file,sha in writer['recipe']['source'].items():assert digest(HERE/file)==sha,file
    tok=Tokenizer.from_file(str(RELEASE/'tokenizer.json'))
    tok.encode_special_tokens=True
    tr,dev,meta=examples(False)
    assert writer['recipe']['data']==meta
    index={}
    for name,data in [('train',tr),('development',dev)]:
        pairs=list(signatures(tok,[x for x,_ in data]))
        index[name]=[set(seq) for seq in zip(*pairs)]
        print(name,len(data),len(index[name][0]),'unique input IDs')
    assert not(index['train'][0]&index['development'][0])
    del tr,dev
    output={'model':writer['sha256'],'adaptation':meta,'scopes':{},'matches':[]}
    def check(group,rows):
        summary=Counter(rows=len(rows))
        for (item,ids),signature in zip(rows,signatures(tok,[x[1] for x in rows]),strict=True):
            found=[]
            for i,measure in enumerate(['exact','normalised']):
                matches=[key for key,splits in index.items() if signature[i] in splits[i]]
                if matches:found.append({'type':measure,'splits':matches})
                summary[measure]+=int(bool(matches))
            if found:output['matches'].append(dict(scope=group,id=item,found=found))
        output['scopes'][group]=summary
        print(group,summary)
    run=args.run
    blind=run/('continuity' if (run/'continuity').is_dir() else 'blind')
    for phase in ('main','controls','stress-results','open'):
        check(phase,[(r['key'],r['ids']) for r in lines(run/'v62'/(phase+'.jsonl'))])
    for version in ['v61','v62']:
        check('pilot/'+version,[(x['input']['id'],x['input']['ids']) for x in read(run/'fresh'/version/'traces.json')])
        check('continuity/'+version,[(x['id'],x['ids']) for x in lines(blind/(version+'.jsonl'))])
    (run/'overlap.json').write_text(json.dumps(output,indent=2)+'\n',encoding='utf8')

if __name__=='__main__':main()
