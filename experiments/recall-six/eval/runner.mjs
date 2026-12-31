import {appendFileSync,existsSync,readFileSync,truncateSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {native,hashes} from '../native.mjs';
import {workspace,prepare,finish,generate,encode} from '../core.mjs';
import {digest,dataHash,here,lines,locked,jsonl,root,read} from './io.mjs';
import {openChats} from './fixtures.mjs';
import {protocol} from './score.mjs';

export const modes=['A','B','C','D'];
const settings={seed:0,decode:'greedy',limit:96,window:160,reserve:48,recent:12};
export function freeze(config,split){
  const {backend,device,batch,out}=config;
  const files=['fixtures.mjs','score.mjs','io.mjs','runner.mjs','report.mjs','run.mjs','../core.mjs','../released.mjs',
    '../memory.mjs','../language.mjs','../resolve.mjs','../native.mjs','../../recall-conversation/story/board.mjs',
    '../../recall-conversation/memory/grid.mjs','../../recall-conversation/chains/reason.mjs',
    '../../recall-conversation/prose/read.mjs'];
  if(backend==='torch')files.push('../batch.py');
  const source=Object.fromEntries(files.map(f=>[f,digest(resolve(here,f))]));
  const assets={model:'recall.bin',wasm:'native/recall.wasm',tokenizer:'tokenizer.json'};
  for(const [k,name] of Object.entries(assets))assert.equal(digest(resolve(here,'../../recall-chat',name)),hashes[k]);
  assert.equal(read(resolve(root,'public/data/recall-chat.json')).quantized.packed,hashes.model);
  const manifest={revision:spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).stdout?.trim(),
    split:dataHash(split),source,hashes,protocol,backend,settings,
    device:backend==='torch'?device:'cpu',batch:backend==='torch'?batch:1,node:process.version};
  locked(resolve(out,'manifest.json'),manifest);
  return manifest;
}
export function schedule(cases,manifest,probes){
  const table=new Map(cases.map(x=>[x.id,x]));
  const main=[],controls=[],stress=[];
  function job(input,mode,condition,position){
    const key=[condition,input.id,mode,0].join('/');
    return {input,key,mode,condition,position};
  }
  const order=n=>modes.slice(n%4).concat(modes.slice(0,n%4));
  let trial=0;
  for(const world of manifest.schedule)for(const side of [0,1]){
    const input=table.get(world+'-'+side),options=order(trial++);
    for(const [j,mode] of options.entries())main.push(job(input,mode,'main',j));
    if(manifest.split!=='full')continue;
    controls.push(job(input,'A','fullWindow'));
    for(const mode of options)controls.push(job(input,mode,'off'));
    if(input.family==='reset'){
      for(const mode of ['B','D']){
        controls.push(job(input,mode,'noMemory'),job(input,mode,'missing'));
      }
      controls.push(job(input,'D','kv'));
    }
    if(input.family==='visible'||input.family==='reset')controls.push(job(input,'D','shuffle'));
    if(input.family!=='intent')controls.push(job(input,'D','goldPlan'),job(input,'D','goldEvidence'));
  }
  const reverse=[];
  for(let i=0;i<main.length;i+=4){
    for(const item of main.slice(i,i+4).reverse())reverse.push({...item,position:3-item.position});
  }
  if(manifest.split==='full'){
    for(const input of probes)for(const mode of order(trial++))stress.push(job(input,mode,'stress'));
  }
  return {main,reverse,controls,stress};
}
async function replay(events,kv=false){
  const w=await workspace(),proposals=[],dictionary=new Map();
  for(const [i,event] of events.entries()){
    const {items,revision}=w.preview(event.text,i);
    proposals.push(items);
    // One authored fact per event. Ambiguity or abstention cannot get a gold patch.
    if(items.length===1&&!items[0].duplicate){
      const next=await w.commit([0],revision);
      if(kv){
        const {id,subject,relation,value}=items[0];
        dictionary.set(id,{id,subject,relation,value,revision:next,sourceTurn:i,generation:next,approved:true});
      }
    } else w.reject();
  }
  w.reject();
  const snapshot=w.snapshot();
  if(kv)snapshot.kvEntries=[...dictionary.values()];
  return {snapshot,proposals};
}
function options(condition,label){
  if(condition==='goldPlan')return {goldPlan:structuredClone(label.plan)};
  if(condition==='goldEvidence')return {goldPlan:structuredClone(label.plan),goldEvidence:label.path.map(e=>({...e,source:'gold'}))};
  return {full:condition==='fullWindow',kv:condition==='kv',missing:condition==='missing',shuffle:condition==='shuffle'};
}
async function start(job,diagnostic){
  const {input:x,condition,mode,key}=job;
  const allowed=mode==='B'||mode==='D';
  const history=['off','noMemory'].includes(condition)?[]:x.history.map(t=>[t.user,t.assistant]);
  const input={history,question:x.question,seed:0};
  const {snapshot,proposals}=allowed?await replay(condition==='noMemory'?[]:x.approvals,condition==='kv'):{};
  if(allowed)input.snapshot=snapshot;
  const state=snapshot?dataHash(snapshot):null;
  const t=await prepare(input,mode,options(condition,diagnostic));
  assert.equal(t.seed,0);
  assert.ok(t.ids.length<=160&&t.cost<=48&&t.ids.every(x=>Number.isInteger(x)&&x>=0&&x<4096));
  if(!allowed){
    assert.ok(!t.evidence.some(e=>['cell','kv'].includes(e.source)));
    assert.equal(t.revision??null,null);
  }
  if(!['fullWindow','goldEvidence'].includes(condition))assert.ok(t.history.length<=12);
  const request={id:key,ids:t.ids,seed:t.seed};
  async function complete(raw){
    const final=await finish(t,raw,snapshot);
    if(snapshot)assert.equal(state,dataHash(snapshot),'Snapshot changed during read');
    // Explicit projection excludes temporary maps, closures and the approval sidecar.
    const diagnostics={};
    for(const field of ['ids','prompt','history','formatted','question','omitted','clipped','reserve','dropped','wanted','overflow',
      'cost','plan','evidence','status','value','reason','revision','fingerprint','ms','stale',
      'checked','origin','verified','verification','failure','error'])diagnostics[field]=final[field];
    return {key,id:x.id,world:x.world,pair:x.pair,side:x.side,family:x.family,kind:x.kind,
      mode,condition,order:job.position,seed:0,state,proposals,...diagnostics,raw};
  }
  return {request,t,complete};
}
async function rank(model,ids,text){
  const answer=encode(text).concat(3);
  assert.ok(answer.length<=96);
  await model.reset();
  let loss=0,pos=0,last=ids.at(-1);
  for(const token of ids.slice(0,-1))await model.step(token,pos++,false,false);
  for(const token of answer){
    const z=await model.step(last,pos++,true,false),max=Math.max(...z);
    let sum=0;
    for(const v of z)sum+=Math.exp(v-max);
    loss+=Math.log(sum)+max-z[token];
    last=token;
  }
  return loss/answer.length;
}
async function wasm(path,jobs,requests){
  const model=await native();
  const cached=[];
  if(existsSync(path)){
    const s=readFileSync(path,'utf8');
    if(!s.endsWith('\n'))truncateSync(path,Buffer.byteLength(s.slice(0,s.lastIndexOf('\n')+1)));
    cached.push(...lines(path));
  }
  for(let i=0;i<cached.length;i++)assert.equal(cached[i].id,requests[i].id);
  for(let i=cached.length;i<jobs.length;i++){
    const r=requests[i],raw=await generate(jobs[i].t,model);
    raw.id=r.id;
    raw.nll=[];
    for(const candidate of r.candidates||[])raw.nll.push(await rank(model,r.ids,candidate));
    appendFileSync(path,JSON.stringify(raw)+'\n');
    if((i+1)%16===0)console.log(i+1,'of',jobs.length);
  }
}
async function infer(config,phase,jobs,requests){
  const {out,backend,python,device,batch}=config;
  const source=resolve(out,phase+'-requests.jsonl'),target=resolve(out,phase+'-responses.jsonl');
  jsonl(source,requests);
  locked(source+'.lock.json',{hash:digest(source)});
  if(backend==='wasm')await wasm(target,jobs,requests);
  else {
    const command=[ '-B',resolve(here,'../batch.py'),'--input',source,'--output',target,'--device',device,'--batch',String(batch) ];
    const proc=spawnSync(python,command,{stdio:'inherit'});
    if(proc.error||proc.status!==0)throw proc.error||Error('Packed inference interrupted, resume with the same command.');
  }
  const outputs=lines(target);
  assert.equal(outputs.length,jobs.length);
  return outputs;
}
export async function runPhase(config,phase,plan,labels,manifest){
  const path=resolve(config.out,phase+'.jsonl');
  const lock=path+'.lock.json';
  if(existsSync(path)&&existsSync(lock)){
    assert.equal(digest(path),read(lock).hash,'Edited output. Use a new --out directory.');
    const rows=lines(path);
    assert.deepEqual(rows.map(x=>x.key),plan.map(x=>x.key));
    console.log('Resumed',phase,rows.length);
    return rows;
  }
  if(!plan.length)return [];
  const jobs=[];
  console.log('Preparing',phase,plan.length);
  for(const item of plan){
    const gold=item.condition.startsWith('gold')?labels.get(item.input.id):undefined;
    jobs.push(await start(item,gold));
  }
  // Choices are attached only to the teacher-forced ranking request after
  // every prompt is fixed. The batch backend calls generate() before rank().
  const requests=jobs.map(({request},i)=>{
    const choices=labels.get(plan[i].input.id)?.answers;
    return choices&&phase!=='reverse'?{...request,candidates:choices}:request;
  });
  const outputs=await infer(config,phase,jobs,requests);
  const result=[];
  for(let i=0;i<jobs.length;i++){
    const raw=outputs[i];
    assert.equal(raw.id,requests[i].id);
    assert.ok(raw.tokens.length<=96);
    const r=await jobs[i].complete(raw);
    const record={...r,config:{...settings,reserve:r.condition==='fullWindow'?0:48,
      backend:manifest.backend,device:manifest.device},hashes,split:manifest.split,manifest:dataHash(manifest)};
    result.push(record);
  }
  jsonl(path,result);
  locked(lock,{hash:digest(path)});
  console.log('Recorded',phase,result.length);
  return result;
}
export async function conversations(config,manifest){
  const chats=openChats.flatMap((text,c)=>modes.map(mode=>({text,c,mode,history:[]})));
  const rows=[];
  for(let i=0;i<openChats[0].length;i++){
    const plan=chats.map(({text,c,mode,history})=>{
      const world='open-'+c,id=world+'-'+i;
      const input={id,world,pair:world,side:i,family:'open',history,question:text[i],approvals:[]};
      return {mode,input,key:['open',id,mode,0].join('/'),condition:'open'};
    });
    const replies=await runPhase(config,'open-'+i,plan,new Map(),manifest);
    replies.forEach((r,k)=>chats[k].history.push({user:r.question,assistant:r.raw.text}));
    rows.push(...replies);
  }
  jsonl(resolve(config.out,'open.jsonl'),rows);
  return rows;
}
