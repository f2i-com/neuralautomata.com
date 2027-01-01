"""Build a private, offline learning curve from counts and validation scores only."""
from pathlib import Path
import argparse, json, time
BASE = Path(__file__).resolve().parent
GROUPS = [('dialogue','Everyday dialogue'),('prose.cosmo','Cosmopedia'),('prose.fineweb','FineWeb'),
          ('intent','Intent examples'),('entity','Entities'),('story','Story examples')]

def load(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))

def millions(n):
    return f'{n/1e6:,.2f}M'

def chart(rows,key,name):
    values = [r['scores'][key]['ppl'] for r in rows]
    delta = [100*(v/values[0]-1) for v in values]
    floor,ceil = min(-.1,*delta),max(.1,*delta)
    def point(r,v):
        x=12+280*r['tokens']/400000000
        y=8+80*(ceil-v)/(ceil-floor)
        return f'{x:.2f}',f'{y:.2f}'
    coord=[point(r,v) for r,v in zip(rows,delta)]
    points=' '.join(','.join(x) for x in coord)
    marks=''.join(f'<circle cx="{x}" cy="{y}" r="3"><title>{millions(r["tokens"])} · {v:.4f}</title></circle>'
                  for (x,y),r,v in zip(coord,rows,values))
    line=point(rows[0],0)[1]
    change=f'{delta[-1]:+.2f}%' if len(rows)>1 else '—'
    return f"""<article><h3>{name}</h3><div class="line"><strong>{values[-1]:.3f}</strong>
    <b class="{'lower' if delta[-1]<0 else 'higher'}">{change}</b></div>
    <svg aria-hidden="true" viewBox="0 0 304 98"><path stroke="#91a1bc" stroke-dasharray="4 4" d="M12 {line} H292"/>
    <polyline points="{points}" stroke="currentColor" fill="none" stroke-width="2.7"/>{marks}</svg>
    <div class="line"><small>7.0 · {values[0]:.3f}</small><small>400M</small></div></article>"""

def build(src,dest):
    text = (src/'learned.log').read_text(encoding='utf-8-sig')
    records=[json.loads(s) for s in text.splitlines() if s.startswith('{') and s.endswith('}') and '"step"' in s]
    last=records[-1]
    meta=load(src/'data/data.json')
    stages=meta['stages']
    plan=meta['train']['tokens']
    checkpoints=sorted([load(f) for f in (src/'trajectory').glob('measure-*.json')],key=lambda r:r['step'])
    assert len(checkpoints)>0 and checkpoints[0]['step']==0 and checkpoints[0]['tokens']==0
    assert all(r['dev']==meta['dev']['sha256'] for r in checkpoints)
    assert all(any(r['step']==l['step'] and r['tokens']==l['tokens'] for l in records) for r in checkpoints[1:])
    latest=checkpoints[-1]
    complete=latest['step']==last['total']==last['step'] and last['tokens']==plan
    if complete:
        writer=load(src/'train/learned/writer.json')
        assert writer['sha256']==latest['model'] and writer['progress'][-1]==last
    progress=last['tokens']/plan
    caption='Training complete' if complete else ('Scoring the final checkpoint' if progress==1 else 'Training in progress')
    state='' if complete else '<meta http-equiv="refresh" content="60">'
    score=millions(latest['tokens'])
    cards=''.join(chart(checkpoints,k,name) for k,name in GROUPS)
    head='<th scope="col">Tokens</th>'+''.join('<th scope="col">'+name+'</th>' for k,name in GROUPS)
    body=''
    for r in checkpoints:
        label='7.0' if not r['step'] else millions(r['tokens'])
        body+='<tr><th scope="row">'+label+'</th>'+''.join(f'<td>{r["scores"][k]["ppl"]:.4f}</td>' for k,_ in GROUPS)+'</tr>'
    steps=''
    count=0
    for i,(k,label) in enumerate([('sustained','Opening dialogue'),('mixed','Mixed text and dialogue'),('conversation','Closing dialogue')]):
        total=stages[k]['tokens']
        where = min(1,max(0,(last['tokens']-count)/total))
        steps+=f'<div><small>0{i+1} &nbsp; · &nbsp; {millions(total)}</small><h3>{label}</h3><progress aria-label="{label}" value="{where}" max="1"></progress></div>'
        count+=total
    assert count==plan
    template=(BASE/'progress.html').read_text(encoding='utf8')
    for k,v in dict(refresh=state,status=caption,tokens=f'{last["tokens"]:,}',pct=f'{100*progress:.1f}%',
        step=f'{last["step"]:,}',total=f'{last["total"]:,}',targets=f'{last["targets"]:,}',
        minutes=f'{last["seconds"]/60:.1f}',stages=steps,charts=cards,score=score,head=head,body=body).items():
        assert '@'+k+'@' in template
        template=template.replace('@'+k+'@',v)
    dest.parent.mkdir(parents=True,exist_ok=True)
    temp=dest.with_suffix('.tmp')
    temp.write_text(template,encoding='utf8',newline='\n')
    temp.replace(dest)
    return complete

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('dest',type=Path)
    p.add_argument('--watch',action='store_true')
    args=p.parse_args()
    limit=time.monotonic()+3*3600
    while time.monotonic()<limit:
        try:
            if build(args.root,args.dest) or not args.watch:break
        except (PermissionError,json.JSONDecodeError):
            if not args.watch:raise
        time.sleep(30)
    else:raise TimeoutError("Run did not finish")
