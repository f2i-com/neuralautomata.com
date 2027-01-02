"""Secondary dev-best endpoints. Separate scratch folders, never change the primary model."""
import tempfile,shutil
from .select import *
def main():
    lock=read(RUN/'selection.json')
    assert files()==lock['files']
    data=inputs('test')
    torch.set_num_threads(3)
    output={}
    def score(s,f,step):
        if step==1536:
            r=read(f/'test.json')
        else:
            target=RUN/'secondary'/f.name
            node('score','test',str(target))
            (target/'cache.json').unlink()
            (target/'final.pt').unlink()
            r=read(target/'test.json')
        return dict(step=step,**reduce_score(r['worlds']),counts=r['readers']['graph'])
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for s,k,f in jobs(SIZE,SEEDS):
            m=read(f/'done.json')
            assert sha(f/'best.pt')==m['best_sha']
            assert lock['models']['main/'+f.name]==m['sha']
            step=max(m['history'],key=lambda h:float(torch.tensor(h['dev']).mean()))['step']
            if step!=1536:
                target=RUN/'secondary'/f.name
                target.mkdir(exist_ok=True,parents=True)
                shutil.copyfile(f/'best.pt',target/'final.pt')
                predict(s,target,*data,'cuda:0')
            else:
                state=load_pt(f/'final.pt')
                assert all(torch.equal(v,state[key]) for key,v in load_pt(f/'best.pt').items())
            output[f.name]=pool.submit(score,s,f,step)
        records={k:v.result() for k,v in output.items()}
    groups={s:reduce_score([records[f'{s}-{k}'] for k in SEEDS]) for s in SIZE}
    write(ROOT/'results/secondary.json',dict(groups=groups,seeds=records))
    for k,v in groups.items():print(k,v['mean'])
if __name__=='__main__':main()
