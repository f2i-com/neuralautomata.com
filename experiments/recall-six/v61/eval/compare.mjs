import assert from 'node:assert/strict';
import {digest,read,lines,json,jsonl,locked,shuffle} from '../../eval/io.mjs';
import {grade,interval,pairs} from '../../eval/score.mjs';

const total=(xs,fn)=>xs.reduce((n,x)=>n+Number(fn(x)),0);
const counts=(xs,fn)=>Object.fromEntries(Object.entries(Object.groupBy(xs,fn)).map(([k,v])=>[k,v.length]));
const index=(xs,fn)=>new Map(xs.map(x=>[fn(x),x]));

// One row of the comparison matrix per world, averaging all seeds before
// resampling. Zero-credit both sides whenever either is absent or ambiguous.
function contrast(a,b,key){
  const old=index(a,x=>x.world);
  assert.equal(a.length,b.length);
  const delta=b.map(x=>x[key]-old.get(x.world)[key]);
  return {...interval(delta),original:total(a,x=>x[key]),trained:total(b,x=>x[key]),
    improved:total(delta,d=>d>0),regressed:total(delta,d=>d<0)};
}

function sampled(rows,mode){
  return pairs(rows.filter(x=>x.mode===mode).map(x=>({...x,raw:x.mark==='pass',pending:x.mark==='pending'})));
}

export function resample(base,dest,infer){
  const at=f=>dest('sampling/'+f);
  const labels=index(lines(dest('labels.jsonl')),l=>l.id);
  const rows=lines(dest('main.jsonl')).filter(r=>r.family==='reset'&&['D','B'].includes(r.mode)&&labels.get(r.id).path.length>1);
  const seeds=[17,29,43];
  assert.equal(rows.length,300);
  const requests=rows.flatMap(r=>seeds.map(seed=>({id:r.key+'-'+seed,ids:r.ids,seed})));
  assert.deepEqual(requests,lines(base('sampling/requests.jsonl')));
  locked(at('plan.json'),{...read(base('sampling/plan.json')),protocol:digest(dest('manifest.json')),inputs:digest(dest('main.jsonl'))});
  const responses=infer('sampling/sample',requests);
  const pending=[];
  const scored=responses.map((raw,i)=>{
    const r=rows[Math.floor(i/3)],seed=seeds[i%3];
    const mark=raw.status==='ok'?grade(raw.text,labels.get(r.id)):'fail';
    if(mark==='pending')pending.push({id:raw.id,history:r.history,question:r.question,text:raw.text});
    return {id:r.id,mode:r.mode,world:r.world,side:r.side,seed,raw,mark,input:r.key};
  });
  jsonl(at('scored.jsonl'),scored);
  const blind=shuffle(pending,62905);
  jsonl(at('key.jsonl'),blind.map(({id},i)=>({i,id})));
  jsonl(at('review.jsonl'),blind.map(({id,...r},i)=>({i,...r})));
  const B=sampled(scored,'B'),D=sampled(scored,'D');
  assert.equal(B.length,75);
  const diff=contrast(B,D,'raw');
  const result={seeds,worlds:75,scheduled:900,completed:total(scored,x=>x.raw.status==='ok'),
    pending:pending.length,denominator:225,B:Math.round(diff.original*3),D:Math.round(diff.trained*3),
    upperB:Math.round(total(B,x=>x.optimistic)*3),upperD:Math.round(total(D,x=>x.optimistic)*3),
    pp:diff.pp,ci95:[diff.lo,diff.hi]};
  json(at('results.json'),result);
}

function audit(path){
  const grades=lines(path('grades.jsonl'));
  const main=lines(path('main.jsonl'));
  const tests=read(path('runtime-recheck.json'));
  const mode={};
  for(const m of 'ABCD'){
    const factual=main.filter(r=>r.mode===m&&r.family!=='intent');
    const origins=counts(factual,r=>r.origin);
    const noAccess=grades.filter(x=>x.condition==='main'&&x.factual&&x.mode===m&&!x.access);
    mode[m]={sides:factual.length,origins,withoutEvidence:{sides:noAccess.length,
      answered:total(noAccess,x=>x.answered),unsupported:total(noAccess,x=>x.unsupported),
      correctGuesses:total(noAccess,x=>x.raw)}};
  }
  return {mode,scripted:grades.length,unsupportedChecked:total(grades,x=>x.unsupportedChecked),
    staleChecked:total(grades,x=>x.staleVerified),replays:tests.checked,changes:tests.changes};
}

export function compare(base,dest,split){
  const full=split==='full';
  const before=read(base('manifest.json')),after=read(dest('manifest.json'));
  assert.equal(before.split,after.split);
  assert.deepEqual(before.settings,after.settings);
  assert.deepEqual(before.protocol,after.protocol);
  assert.notEqual(before.hashes.model,after.hashes.model);
  const result={split,model:[before.hashes.model,after.hashes.model],
    criterion:'Recall 6.1 minus Recall 6 in D, both greedy raw sides on the same multi-step reset worlds. A gain needs a wholly positive interval.',
    interval:before.protocol.interval,resamples:before.protocol.resamples,
    inputs:{},groups:{},original:audit(base),trained:audit(dest)};
  for(const f of full?['main','reverse','controls','stress-results']:['main','reverse']){
    const name=f+'-requests.jsonl';
    assert.equal(digest(base(name)),digest(dest(name)));
    result.inputs[f]={rows:lines(dest(name)).length,sha256:digest(dest(name))};
  }
  const table=path=>lines(path('grades.jsonl')).filter(r=>r.factual&&r.condition==='main');
  const old=table(base),updated=table(dest);
  assert.deepEqual(old.map(x=>x.key),updated.map(x=>x.key));
  const groups={overall:()=>true,multi:x=>x.family==='reset'&&x.depth>1,direct:x=>x.family==='reset'&&x.depth===1};
  for(const name of new Set(old.map(x=>x.family)))groups[name]=x=>x.family===name;
  for(const [name,include] of Object.entries(groups)){
    const modes=result.groups[name]={};
    for(const mode of 'ABCD'){
      const byWorld=xs=>pairs(xs.filter(x=>x.mode===mode&&include(x)));
      const a=byWorld(old),b=byWorld(updated);
      modes[mode]=Object.fromEntries(['raw','rank','checked','optimistic'].map(k=>[k,contrast(a,b,k)]));
      const oldByWorld=index(a,x=>x.world);
      modes[mode].pessimisticPP=interval(b.map(x=>x.raw-oldByWorld.get(x.world).optimistic))?.pp;
      modes[mode].optimisticPP=interval(b.map(x=>x.optimistic-oldByWorld.get(x.world).raw))?.pp;
    }
  }
  if(full){
    const samples=path=>lines(path('sampling/scored.jsonl'));
    const a=samples(base),b=samples(dest);
    assert.deepEqual(a.map(x=>x.raw.id),b.map(x=>x.raw.id));
    result.sampled={};
    for(const mode of ['B','D']){
      const diff=contrast(sampled(a,mode),sampled(b,mode),'raw');
      result.sampled[mode]={...diff,original:Math.round(3*diff.original),trained:Math.round(3*diff.trained),denominator:225};
    }
  }
  json(dest('writer-comparison.json'),result);
  return result;
}
