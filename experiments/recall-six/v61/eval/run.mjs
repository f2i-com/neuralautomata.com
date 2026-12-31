// A matched re-evaluation. Frozen Recall 6 constructs the inputs. Only IDs enter
// free generation. Independent state replay must reproduce every checked answer.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {existsSync,statSync} from 'node:fs';
import {cli,digest,read,lines,json,jsonl,dataHash,locked,root,here} from '../../eval/io.mjs';
import {fixtures,openChats} from '../../eval/fixtures.mjs';
import {schedule,modes} from '../../eval/runner.mjs';
import {report} from '../../eval/report.mjs';
import {prepare,finish,workspace} from '../../core.mjs';
import {check} from '../../resolve.mjs';
import {hashes} from './native.mjs';
import {resample,compare} from './compare.mjs';

const config=cli(),{split,device,python,batch,args}=config;
if(args.includes('--backend')&&config.backend!=='torch')throw Error('Use the torch backend, CPU or CUDA.');
const option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const out=resolve(option('--out',resolve(root,'checks/recall-six-one',split,'trained')));
const baseline=resolve(option('--baseline',resolve(dirname(out),'original')));
assert.notEqual(out,baseline,'Use separate output paths');
const dest=name=>resolve(out,name),base=name=>resolve(baseline,name),file=name=>resolve(here,name);
Object.assign(config,{backend:'torch',out});
function run(command,...argv){
  const proc=spawnSync(command,argv,{stdio:'inherit'});
  if(proc.status!==0)throw proc.error||Error('Failed '+argv.join(' '));
}
const node=(script,...args)=>run(process.execPath,file(script),...args);
const study=['--'+split,'--out'];
if(!existsSync(base('results.json'))){
  node('run.mjs',...study,baseline,'--backend','torch','--device',device,'--batch',String(batch),'--python',python);
}
node('verify.mjs',...study,baseline);
if(!existsSync(base('runtime-recheck.json')))node('recheck.mjs',...study,baseline);
assert.equal(read(base('runtime-recheck.json')).changes,0);
const reference=read(base('manifest.json'));
assert.equal(reference.backend,'torch');
assert.equal(reference.device,device);
assert.equal(reference.batch,batch);
assert.equal(reference.node,process.version);
assert.notEqual(hashes.model,reference.hashes.model,'Choose the trained writer');
assert.equal(hashes.model,digest(file('../v61/recall.bin')));
assert.equal(hashes.tokenizer,reference.hashes.tokenizer);
assert.equal(hashes.wasm,reference.hashes.wasm);
const {cases,manifest:splitSpec,labels,probes}=fixtures(config);
assert.equal(dataHash(splitSpec),reference.split);
const sources=['recheck.mjs','verify.mjs','../sample.mjs','../v61/writer.json',
  ...['run.mjs','native.mjs','backend.py','compare.mjs'].map(x=>'../v61/eval/'+x)];
const source={...reference.source,...Object.fromEntries(sources.map(f=>[f,digest(file(f))]))};
const manifest={...reference,source,hashes,baseline:dataHash(reference),
  comparison:'Writer 6.1 minus original on identical IDs, both raw sides on 75 multi-step reset worlds. All other writer contrasts exploratory.'};
locked(dest('manifest.json'),manifest);
const phases=schedule(cases,splitSpec,probes),outputs={};
const labelMap=new Map(labels.map(l=>[l.id,l]));
function seal(name,rows){
  const path=dest(name+'.jsonl');
  if(existsSync(path+'.lock.json')){
    assert.equal(digest(path),read(path+'.lock.json').hash);
    assert.equal(dataHash(lines(path)),dataHash(rows),'Changed data. Start a new run.');
  }else{
    jsonl(path,rows);
    locked(path+'.lock.json',{hash:digest(path)});
  }
}
function infer(name,requests){
  const input=dest(name+'-requests.jsonl'),output=dest(name+'-responses.jsonl');
  seal(name+'-requests',requests);
  run(python,'-B',file('../v61/eval/backend.py'),'--device',device,'--batch',String(batch),'--input',input,'--output',output);
  const response=lines(output);
  assert.equal(read(output+'.manifest.json').model,hashes.model);
  assert.deepEqual(response.map(r=>r.id),requests.map(r=>r.id));
  for(const r of response)assert.ok(r.tokens.length<=96&&['ok','empty'].includes(r.status));
  return response;
}
const identity={hashes,manifest:dataHash(manifest),split:reference.split};
// Whitelist the prepared input only. Never copy the original writer's text,
// verification decision, measured latency or checked answer.
const fields=['key','id','world','pair','side','family','kind','mode','condition','order','seed','state','proposals',
  'ids','prompt','history','formatted','question','omitted','clipped','reserve','dropped','wanted','overflow',
  'cost','plan','evidence','status','value','reason','revision','fingerprint','config'];
const inputOnly=r=>Object.fromEntries(fields.filter(k=>k in r).map(k=>[k,r[k]]));
for(const [phase,plan] of Object.entries(phases)){
  if(!plan.length){outputs[phase]=[];continue}
  const name=phase==='stress'?'stress-results':phase;
  const requests=lines(base(name+'-requests.jsonl'));
  const replies=infer(name,requests);
  const prepared=lines(base(name+'.jsonl')).map(inputOnly);
  const rows=prepared.map((t,i)=>{
    assert.equal(t.key,plan[i].key);
    assert.deepEqual(t.ids,requests[i].ids);
    const raw=replies[i];
    return {...t,...identity,ms:null,raw,...check(t,raw),stale:false};
  });
  seal(name,rows);
  outputs[phase]=rows;
  console.log(name,rows.length,'matched inputs');
}
// Natural trajectories use their own previous raw replies. No replayed
// baseline text or neutral acknowledgements enter these four exchanges.
if(split==='full'){
  const chats=openChats.flatMap((questions,c)=>modes.map(mode=>({questions,c,mode,history:[]})));
  outputs.open=[];
  for(let turn=0;turn<openChats[0].length;turn++){
    const jobs=await Promise.all(chats.map(async({mode,history,c,questions})=>{
      const world='open-'+c,id=world+'-'+turn,key='open/'+id+'/'+mode+'/0';
      const snapshot=['B','D'].includes(mode)?(await workspace()).snapshot():undefined;
      const t=await prepare({question:questions[turn],history,seed:0,...(snapshot?{snapshot}:{})},mode);
      return {key,id,world,t,snapshot};
    }));
    const name='open-'+turn;
    const raw=infer(name,jobs.map(({key,t})=>({id:key,ids:t.ids,seed:0})));
    const rows=await Promise.all(jobs.map(async({key,id,world,t,snapshot},i)=>{
      const r=await finish(t,raw[i],snapshot);
      chats[i].history.push([r.question,r.raw.text]);
      return {...r,...identity,key,id,world,pair:world,side:turn,family:'open',condition:'open',
        state:snapshot?dataHash(snapshot):null,config:{...reference.settings,backend:'torch',device},ms:null};
    }));
    seal(name,rows);
    outputs.open.push(...rows);
  }
  seal('open',outputs.open);
}
// Run the independent stateful replay before scoring. It reconstructs every
// workspace from user events, reruns prepare and finish and checks the paths.
node('recheck.mjs',...study,out);
const replay=read(dest('runtime-recheck.json'));
assert.equal(replay.checked,Object.values(outputs).flat().length);
assert.deepEqual(replay.changedSources,[]);
const result=report(config,outputs,phases,labelMap);
const archive=resolve(root,'site/downloads/recall-six-one.softn');
result.limits.archiveBytes=existsSync(archive)?statSync(archive).size:null;
result.limits.ok&&=result.limits.archiveBytes<=64*1024*1024;
json(dest('results.json'),result);
node('verify.mjs',...study,out);
assert.equal(result.scheduled,result.completed);
if(split==='full'){
  node('../sample.mjs',baseline,device);
  resample(base,dest,infer);
}
const comparison=compare(base,dest,split);
console.log('Matched writer difference',comparison.groups.multi.D.raw);
console.log('6.1 D vs B',result.primary);
