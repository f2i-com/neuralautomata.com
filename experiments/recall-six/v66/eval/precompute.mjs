// Optional speedup. Generate token outputs for 6.5 controls before training.
// All IDs are looked up by exact model and prompt hashes during the study.
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {packed,route,lab} from '../../v64/eval/engine.mjs';
import {read,lines,locked,dataHash} from '../../eval/io.mjs';
import {freeze,probes} from './protocol.mjs';
import * as reader from '../../v65/chat.mjs';
const [base,out,device='cpu']=process.argv.slice(2);
if(!base||!out)throw Error('Supply the archived 6.5 primary folder, new output folder and device.');
const ids=new Map();
const put=x=>ids.set(dataHash(x),x);
for(const name of ['legacy','routed','live','fresh','reserved']){
 for(const r of lines(resolve(base,name,name==='legacy'?'v65.jsonl':'v65-v65.jsonl')))put(r.ids);
}
for(const t of probes())put((await route(reader,t.question,t.history)).turn.ids);
mkdirSync(out,{recursive:true});
freeze(out);
const inputs=resolve(out,'inputs.json');
locked(inputs,[...ids.values()]);
console.log('Recorded',ids.size,'unique inputs');
for(const [name,folder] of [['ternary','ternary'],['q4','large'],['compact','']]){
 const m=packed(resolve(lab,'v65',folder));
 const run=spawnSync('python',['-B','-u',resolve(lab,'v65/eval/decode_scale.py'),m.path,m.sha256,device,inputs,resolve(out,name+'.jsonl'),'--batch',device==='cpu'?'8':'48'],{stdio:'inherit'});
 if(run.status!==0)throw run.error||Error(name+' decode failed');
}
