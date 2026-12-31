// Exploratory writer swap. Each writer receives every factual request exactly
// as prepared in each app run. No labels, evidence metadata or grading code
// enter the Python process. Generated replies never change the old histories.
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest,read,lines,json,jsonl,dataHash} from '../../eval/io.mjs';
import {sessions,score} from './protocol.mjs';

const [dir,device='cpu']=process.argv.slice(2);
if(!dir)throw Error('Supply the completed chats directory and optionally a Torch device.');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const file=name=>resolve(dir,name),out=name=>file('swap/'+name);
const all=lines(file('cases.jsonl'));
assert.equal(dataHash(all),read(file('freeze.json')).cases);
assert.deepEqual(all.slice(0,sessions().length),sessions());
const versions=['v62','v63'];
const tests=[],requests=[];
for(const reader of versions){
  const spec=read(file(reader+'.contract.json'));
  const source=file(reader+'.jsonl');
  assert.equal(spec.digest,digest(source));
  assert.equal(spec.spec.model,digest(resolve(root,reader,'recall.bin')));
  const chats=lines(source);
  for(const row of chats){
    const c=all[row.i],test=c.turns[row.j];
    if(c.previous||!test.target)continue;
    const kind=['control','ask','tell'].includes(test.kind)?test.kind:'long';
    assert.equal(test.question,row.question);
    const id=[reader,row.i,row.j].join('-');
    requests.push({id,ids:row.ids,seed:0});
    tests.push({reader,kind,test,tokens:row.raw.tokens});
  }
}
assert.equal(requests.length,180);
const path=out('requests.jsonl');
jsonl(path,requests);
const result={device,prompts:digest(path),writers:{}};
for(const writer of versions){
  const model=resolve(root,writer,'recall.bin');
  const sha=digest(model);
  const output=out(writer+'.jsonl');
  const run=spawnSync('python',['-B',resolve(root,'v61/eval/backend.py'),'--input',path,'--output',output,'--model',model,
    '--sha256',sha,'--device',device,'--batch','30'],{stdio:'inherit'});
  if(run.error||run.status!==0)throw run.error||Error('Inference failed.');
  const rows=lines(output);
  assert.equal(rows.length,requests.length);
  const record=result.writers[writer]={model:sha,comparable:0,identical:0};
  for(const [i,{id,text,status,tokens}] of rows.entries()){
    assert.equal(id,requests[i].id);
    assert.equal(status,'ok');
    const {reader,kind,test,tokens:prior}=tests[i];
    if(reader===writer){
      record.comparable++;
      record.identical+=dataHash(tokens)===dataHash(prior);
    }
    const group=(record[reader]??={})[kind]??={n:0,correct:0};
    group.n++;
    group.correct+=score(test,text).pass;
  }
}
json(out('results.json'),result);
console.log(JSON.stringify(result,null,2));
