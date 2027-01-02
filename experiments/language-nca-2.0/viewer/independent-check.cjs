/* Read-only audit. Compare the frozen and current worker in memory, including dialogue state. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),crypto=require('node:crypto');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const {once}=require('node:events');
const R=require('./reader.js');
require('./net.js');require('./logic.js');
const file=p=>fs.readFileSync(path.resolve(__dirname,'..',p));
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const set=a=>[...new Set(a)].sort((x,y)=>x-y).join(',');
const primary='runs/main/5m-11/int8.bin';
const weightFile=fs.existsSync(path.resolve(__dirname,'..',primary))?primary:'viewer/model.bin';
const weights=()=>file(weightFile);
const kernel=()=>file('viewer/kernels.wasm');

if(!isMainThread){
  // Run each real offline worker with its own state and weight arena.
  globalThis.self=globalThis;
  globalThis.postMessage=m=>parentPort.postMessage(m);
  self.resources20={'model.bin':weights().toString('base64'),'kernels.wasm':kernel().toString('base64')};
  if(workerData.frozen)require('./worker.frozen.js');
  else require('./worker.js');
  parentPort.on('message',data=>self.onmessage({data}));
}

function verifyScores(report,panel,traces){
  for(const method of ['rules','worker']){
    let n=0,exact=0,action=0,content=0,allCorrect=0,macro=0,strict=0,strictMacro=0,strictComplete=0;
    const wrongRelation=[];
    for(const p of panel){
      const original=p.text.split('.').map(x=>x.trim());
      let perStory=0,strictPerStory=0;
      for(const [i,t] of p.turns.entries()){
        const r=traces[n++];
        assert.equal(r.id,p.id);assert.equal(r.turn,i+1);assert.equal(r.question,t.question);
        const a=r[method];
        if(t.action==='ANSWER')assert.ok(t.sentences.some(s=>original[s-1].includes(t.value)));
        for(const f of a.evidence){
          const originalText=Array.from(p.text).slice(...f.span).join('').trim();
          assert.equal(originalText,original[f.sentence-1]+'.');
        }
        const fields=a.action===t.action&&(!t.subject||a.subject===t.subject)&&a.value===t.value&&
          (t.action!=='ANSWER'||a.relation===t.relation)&&
          (t.candidates||[]).every(x=>a.candidates.includes(x));
        const supported=fields&&set(a.evidence.map(e=>e.sentence))===set(t.sentences);
        assert.equal(supported,a.exact);
        if(a.action===t.action)action++;
        if(fields)content++;
        if(supported){
          exact++;perStory++;
          if(t.relation&&t.relation!==a.relation){
            assert.equal(t.action,'UNKNOWN');
            wrongRelation.push([p.id,i+1,t.relation,a.relation]);
          }else{
            strict++;
            strictPerStory++;
          }
        }
      }
      if(perStory===p.turns.length)allCorrect++;
      if(strictPerStory===p.turns.length)strictComplete++;
      macro+=perStory/p.turns.length;
      strictMacro+=strictPerStory/p.turns.length;
    }
    const c=report.systems[method];
    assert.deepEqual([n,exact,action,content,allCorrect],[report.turns,c.exact,c.correctAction,c.content,c.completeDialogue]);
    assert.equal(strict,method==='worker'?94:128);
    console.log(method,{n,exact,action,content,allCorrect,macro:macro/panel.length,
      strict,strictMacro:strictMacro/panel.length,strictComplete,wrongRelation});
  }
  const lost=traces.filter(x=>x.rules.exact&&!x.worker.exact);
  console.log('Rules-only successes',Object.fromEntries([...new Set(lost.map(x=>x.worker.reason))].map(
    reason=>[reason,lost.filter(x=>x.worker.reason===reason).length])));
}
function verifyTrace(doc,a,row){
  assert.ok(R.validate(doc,a));
  const evidence=a.evidence.map(id=>{
    const f=doc.facts.find(x=>x.id===id);
    return {id,relation:f.relation,subject:f.subjectName,value:f.value,sentence:f.source.sentence,
      span:f.source.span,subjectSpan:f.subjectSpan,objectSpan:f.objectSpan};
  });
  const {exact,failure,...old}=row.worker;
  const network={relation:a.neural.relation,score:a.neural.score,decision:a.neural.decision,
    frame:a.frame,raw:a.raw,validated:a.validated,fallback:a.fallback};
  assert.deepEqual({action:a.action,subject:a.subject,relation:a.relation||'',value:a.value,
    candidates:a.candidates,reason:a.reason,evidence,text:a.text,network},old);
}
function client(frozen){
  const worker=new Worker(__filename,{workerData:{frozen}});
  let id=0;
  // Each worker receives one request at a time. Init also sends one progress message.
  async function call(m){
    const wanted=++id;
    worker.postMessage({...m,id:wanted});
    while(true){
      const [r]=await once(worker,'message');
      assert.equal(r.id,wanted);
      if(r.type==='progress')continue;
      if(r.type==='error')throw Error(r.message);
      return r;
    }
  }
  return {call,stop:()=>worker.terminate()};
}
function decision({text,validated,fallback,...unchanged}){return unchanged}
async function replay(report,panel,traces){
  const previous=client(true),current=client(false);
  const both=m=>Promise.all([previous.call(m),current.call(m)]);
  let n=0,changed=0,changedValidated=0,changedFallback=0,records=0,admitted=0;
  const reasons={},examples={};
  try{
    const [init,other]=await both({type:'init'});
    assert.deepEqual(init,other);
    assert.equal(init.model,report.worker.model);assert.equal(init.precision,report.worker.precision);
    for(const p of panel){
      const [a,b]=await both({type:'read',text:p.text});
      assert.deepEqual(a,b);
      records+=a.doc.facts.length;admitted+=a.doc.neural.admitted.length;
      for(const t of p.turns){
        const [left,right]=await both({type:'ask',reader:'graph',mode:'template',question:t.question});
        assert.equal(left.type,'answer');assert.equal(right.type,'answer');
        const old=left.answer,now=right.answer;
        verifyTrace(a.doc,old,traces[n++]);
        assert.ok(R.validate(b.doc,now));
        assert.deepEqual(left.state,right.state);
        assert.deepEqual(decision(old),decision(now));
        if(old.validated!==now.validated)changedValidated++;
        if(old.fallback!==now.fallback)changedFallback++;
        if(old.text!==now.text){
          changed++;
          reasons[old.reason]=(reasons[old.reason]||0)+1;
          examples[old.reason]??={story:p.id,question:t.question,old:old.text,current:now.text};
        }
      }
    }
    assert.deepEqual([n,records,admitted],[report.turns,report.extracted,report.admitted]);
    console.log('Graph/template worker replay',{turns:n,unchangedDecisions:n,unchangedStates:n,
      changedText:changed,changedValidated,changedFallback,reasons,examples});
  }finally{await Promise.all([previous.stop(),current.stop()])}
}
async function probe(){
  const net=await ReadingNet.load(Uint8Array.from(weights()).buffer,Uint8Array.from(kernel()).buffer);
  const stories=['Finn trusts Luca. Luca trusts Nell.','Finn trusts Luca. Mina trusts Luca. Luca trusts Nell.'];
  for(const text of stories){
    console.log(text);
    const doc=R.read(text),n=Logic20.encodeDoc(net,doc);
    for(const q of ['Who trusts Luca?','Who is trusted by Luca?','Who does the person Finn trusts trust?',
                    'Who is trusted by the person Finn trusts?']){
      const a=R.ask(doc,{},q),b=Logic20.decide(doc,{},q,net,n);
      console.log(q,'rules',a.text,'worker',b.text);
    }
  }
}
async function main(){
  const summary=file('results/independent.json'),report=JSON.parse(summary);
  const source=file('independent/panel.json'),archive=file('results/independent.jsonl.gz');
  assert.equal(digest(source),report.sourceSha256);
  assert.equal(digest(archive),report.traceSha256);
  assert.equal(digest(weights()),report.weightsSha256);
  for(const [name,hash] of Object.entries(report.scripts)){
    const source=name==='worker.js'?'worker.frozen.js':name;
    assert.equal(digest(file('viewer/'+source)),hash,source);
  }
  console.log('Worker hashes',{weightFile,frozen:report.scripts['worker.js'],current:digest(file('viewer/worker.js')),
      presentation:digest(file('viewer/presentation.js'))});
  const panel=JSON.parse(source),traces=zlib.gunzipSync(archive).toString('utf8').trim().split('\n').map(x=>JSON.parse(x));
  assert.equal(traces.length,report.turns);
  verifyScores(report,panel,traces);
  await replay(report,panel,traces);
  await probe();
  assert.equal(digest(file('results/independent.json')),digest(summary));
  assert.equal(digest(file('results/independent.jsonl.gz')),digest(archive));
}
if(isMainThread)main().catch(e=>{console.error(e);process.exitCode=1});
