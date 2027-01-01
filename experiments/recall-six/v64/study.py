"""Local-only training, export and isolated reproduction from the site root."""
import argparse,hashlib,json,shutil,subprocess,sys,time
from pathlib import Path
HERE=Path(__file__).resolve().parent
SITE=HERE.parents[2]
LAB=HERE.relative_to(SITE)
EXTRA="""package.json public/catalogue.js public/player.js public/player.css public/site.js public/figures/recall-six-four.svg
src/catalogue.mjs src/recall-writers.mjs src/softn.mjs
tools/catalogue-check.py tools/nav-check.py tools/six.mjs tools/six-check.py tools/six-four-check.py tools/six-four-baseline.py""".split()

def dispatch(*cmd,cwd=SITE):
    print('+',' '.join(map(str,cmd)),flush=True)
    subprocess.run(list(map(str,cmd)),cwd=cwd,check=True)
def sha(file):return hashlib.sha256(file.read_bytes()).hexdigest()
def write(path,obj):path.write_text(json.dumps(obj,indent=2)+'\n',encoding='utf8',newline='\n')
def read(path):return json.loads(path.read_text(encoding='utf8'))

def stage(dest):
    # Export the tracked base without the working tree's unrelated edits.
    # Overlay only the 6.4 paths to keep this usable before publication.
    dest=dest.resolve()
    if dest.exists():raise FileExistsError(dest)
    dest.mkdir(parents=True)
    dispatch('git','checkout-index','--all','--prefix='+dest.as_posix()+'/')
    names=[Path(p) for p in EXTRA]+[f.relative_to(SITE) for f in HERE.rglob('*') if f.is_file() and
          '__pycache__' not in f.parts and f.suffix in ('.mjs','.py','.md','.html','.svg','.css','.txt','.bin','.json')]
    for p in names:
        (dest/p).parent.mkdir(exist_ok=True,parents=True)
        shutil.copyfile(SITE/p,dest/p)
    return names

def run(a):
    start=time.monotonic()
    out=a.out.resolve()
    if out in (SITE,HERE) or HERE in out.parents:raise ValueError('Choose an independent output directory')
    if (out/'done.json').exists() or (out.exists() and any(out.iterdir()) and not a.resume):
        raise FileExistsError('Use a fresh directory or --resume a partial study')
    out.mkdir(parents=True,exist_ok=True)
    job=dict(stage=a.stage,device=a.device,seed=a.seed,parserSeed=a.parser_seed,smoke=a.smoke,
             input=str(a.input.resolve()) if a.input else None)
    state=out/'job.json'
    if state.exists() and job!=read(state):raise RuntimeError('Study settings have changed')
    write(state,job)
    work=(out/'training' if a.stage=='reproduce' else out) if a.stage!='select' else a.input.resolve()
    selected=out/'selected' if a.stage=='reproduce' else out
    extra=['--smoke'] if a.smoke else []
    if a.resume:extra.append('--resume')
    python=sys.executable
    if a.stage!='select':
        dispatch(python,'-B',HERE/'parser/train.py','--device',a.device,'--seed',a.parser_seed,'--out',work/'parser',*extra)
        dispatch('node',HERE/'parser/test.mjs',work/'parser')
        for arm in ['new','mixed']:
            dispatch(python,'-B',HERE/'adapt.py','--arm',arm,'--device',a.device,'--seed',a.seed,'--out',work/arm,*extra)
    if a.stage!='train':
        if not (selected/'writer.json').exists():
            dispatch(python,'-B',HERE/'choose.py','--device',a.device,'--seed',a.seed,'--input',work,'--out',selected,
                     *(['--smoke'] if a.smoke else []))
        assert sha(selected/'recall.bin')==read(selected/'writer.json')['sha256']
        (selected/'parser').mkdir(exist_ok=True)
        for name in ('reader.json','reference.json'):shutil.copyfile(work/'parser'/name,selected/'parser'/name)
        dispatch('node',HERE/'parser/test.mjs',selected/'parser')
    if a.stage=='reproduce':
        site=out/'candidate'
        if not site.exists():stage(site)
        if not (site/'package.json').exists():raise RuntimeError('Incomplete staging, use a new --out')
        for name in ('recall.bin','writer.json','writer-reference.json','parser/reader.json','parser/reference.json'):
            (site/LAB/name).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(selected/name,site/LAB/name)
        npm=shutil.which('npm.cmd') or shutil.which('npm')
        dispatch(npm,'ci','--offline',cwd=site)
        dispatch(npm,'run','build',cwd=site)
        dispatch('node',LAB/'test.mjs',*(['--smoke'] if a.smoke else []),cwd=site)
        dispatch('node',LAB/'benchmark.mjs','--smoke' if a.smoke else '--full','--device',a.device,
                 '--out',out/'evaluation','--train',work,*(['--resume'] if a.resume else []),cwd=site)
        if not a.smoke:
            dispatch(npm,'run','test:recall-six-three',cwd=site)
            dispatch(npm,'test',cwd=site)
        package=site/'site/downloads/recall-six-four.softn'
        shutil.copyfile(package,out/package.name)
        job['archive']=sha(package)
    write(out/'done.json',dict(job,seconds=time.monotonic()-start))
    print('Completed',out,flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('stage',choices=['train','select','reproduce'])
    p.add_argument('--device',default='cpu')
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--input',type=Path)
    p.add_argument('--seed',type=int,default=641733)
    p.add_argument('--parser-seed',type=int,default=6401)
    p.add_argument('--resume',action='store_true')
    size=p.add_mutually_exclusive_group()
    size.add_argument('--smoke',action='store_true')
    size.add_argument('--full',action='store_true')
    args=p.parse_args()
    if args.stage=='select' and not args.input:p.error('Supply --input with the training directory')
    run(args)
