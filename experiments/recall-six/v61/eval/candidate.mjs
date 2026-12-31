// Evaluate a second packed writer without replacing the installed demo,
// touching the original results, or editing either frozen evaluation harness.
import assert from 'node:assert/strict';
import {resolve,dirname,basename} from 'node:path';
import {existsSync,copyFileSync,mkdirSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {cli,root,here,digest,locked,read} from '../../eval/io.mjs';

const {out,args,device,batch,python,split}=cli();
function option(key){
  if(!args.includes(key))throw Error('Missing '+key);
  return resolve(args[args.indexOf(key)+1]);
}
const writer=option('--writer'),baseline=option('--baseline');
assert.equal(out,option('--out'));
const runtime=resolve(dirname(out),basename(out)+'-runtime');
const control=resolve(runtime,'control');
const version='experiments/recall-six/v61';
const ref=read(resolve(baseline,'manifest.json'));
assert.ok(existsSync(resolve(baseline,'runtime-recheck.json'))&&read(resolve(baseline,'audit.json')).verified);
assert.equal(read(resolve(baseline,'split.json')).split,split);
assert.equal(device,ref.device);
assert.equal(batch,ref.batch);
const sha256=read(resolve(writer,'writer.json')).sha256;
assert.equal(sha256,digest(resolve(writer,'recall.bin')));
assert.notEqual(sha256,ref.hashes.model);
for(const path of [out,runtime]){
  assert.ok(path!==root&&path!==writer&&path!==baseline);
  if(existsSync(path)&&readdirSync(path).length&&!existsSync(resolve(path,'candidate-run.json')))
    throw Error('Select an unused output directory: '+path);
  locked(resolve(path,'candidate-run.json'),{sha256,split,device,batch,baseline:digest(resolve(baseline,'manifest.json')),
    runner:digest(resolve(here,'../v61/eval/run.mjs'))});
}
function copy(source,target){
  mkdirSync(dirname(target),{recursive:true});
  if(existsSync(target))assert.equal(digest(target),digest(source),'Runtime file changed. Choose a new --out directory.');
  else copyFileSync(source,target);
}
const files=[
  'public/data/recall-chat.json','experiments/recall-chat/tokenizer.json',
  'experiments/recall-chat/native/recall.wasm','experiments/recall-chat/recall.bin',
  ...['recurrent/weights.mjs','recurrent/model.mjs','story/reply.mjs'].map(x=>'experiments/recall-conversation/'+x),
  ...['eval/verify.mjs','eval/recheck.mjs','sample.mjs','v61/chat.mjs'].map(x=>'experiments/recall-six/'+x),
  ...['run.mjs','backend.py','compare.mjs','native.mjs','compatibility.mjs','evidence.mjs']
    .map(x=>version+'/eval/'+x)
];
for(const file of files)copy(resolve(root,file),resolve(runtime,file));
const parity=resolve(runtime,version,'eval/parity.mjs');
if(!existsSync(parity))copy(resolve(root,version,'eval/parity.mjs'),parity);
for(const [key,sha] of Object.entries(ref.source)){
  const src=resolve(here,key);
  assert.ok(src.startsWith(resolve(root,'experiments')+'/')||src.startsWith(resolve(root,'experiments')+'\\'));
  assert.equal(digest(src),sha);
  copy(src,resolve(runtime,'experiments/recall-six/eval',key));
}
for(const name of ['writer.json','recall.bin'])copy(resolve(writer,name),resolve(runtime,version,name));
// Verification and the old sampler regenerate rating sheets. Give them a
// private copy so no one re-running a candidate can overwrite original ratings.
for(const sub of split==='full'?['','sampling']:['']){
  for(const name of readdirSync(resolve(baseline,sub))){
    if(!/\.jsonl?$/.test(name))continue;
    const target=resolve(control,sub,name);
    if(!existsSync(target))copy(resolve(baseline,sub,name),target);
  }
}
function run(script,...args){
  const proc=spawnSync(process.execPath,[resolve(runtime,version,'eval',script+'.mjs'),...args],{stdio:'inherit'});
  if(proc.error||proc.status)throw proc.error||Error(script+' failed');
}
run('run','--'+split,'--out',out,'--baseline',control,'--device',device,'--batch',String(batch),'--python',python);
if(split==='full'){
  run('evidence',control,out);
  run('compatibility',out);
}
console.log('Candidate',sha256,out);
