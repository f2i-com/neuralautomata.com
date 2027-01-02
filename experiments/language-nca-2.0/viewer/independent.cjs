/* Run the browser worker on unlabelled text and questions. Ground truth enters only scoring. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const R=require('./reader.js');
const here=__dirname,root=path.dirname(here),modelDir=path.join(root,'runs','main','5m-11');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const scripts=['reader.js','logic.js','net.js','worker.js','kernels.wasm','independent.cjs'];

if(!isMainThread){
  // The browser's offline entry point uses a base64 resource map and worker messages.
  globalThis.self=globalThis;
  globalThis.postMessage=m=>parentPort.postMessage(m);
  self.resources20=workerData;
  require('./net.js');
  require('./logic.js');
  require('./worker.js');
  parentPort.on('message',data=>self.onmessage({data}));
}
function workerClient(model,kernel){
  const worker=new Worker(__filename,{workerData:{'kernels.wasm':kernel.toString('base64'),'model.bin':model.toString('base64')}});
  let id=0;
  const requests=new Map();
  worker.on('message',m=>{
    if(m.type==='progress')return;
    const p=requests.get(m.id);
    if(!p)return;
    requests.delete(m.id);
    if(m.type==='error')p.reject(Error(m.message));
    else p.resolve(m);
  });
  worker.on('error',err=>{for(const p of requests.values())p.reject(err);requests.clear()});
  return {
    call:message=>new Promise((resolve,reject)=>{
      requests.set(++id,{resolve,reject});
      worker.postMessage({...message,id});
    }),
    stop:()=>worker.terminate()
  };
}
function proof(doc,a){
  const facts=a.evidence.map(id=>doc.facts.find(f=>f.id===id));
  assert.ok(R.validate(doc,a));
  return facts.map(f=>({id:f.id,relation:f.relation,subject:f.subjectName,value:f.value,
    sentence:f.source.sentence,span:f.source.span,subjectSpan:f.subjectSpan,objectSpan:f.objectSpan}));
}
function summary(doc,a){
  const trace={action:a.action,subject:a.subject,relation:a.relation||'',value:a.value,
    candidates:a.candidates,reason:a.reason,evidence:proof(doc,a),text:a.text};
  if(a.neural)trace.network={relation:a.neural.relation,score:a.neural.score,decision:a.neural.decision,
    frame:a.frame,raw:a.raw,validated:a.validated,fallback:a.fallback};
  return trace;
}
async function infer(client,story){
  const doc=R.read(story.text),state={};
  const read=await client.call({type:'read',text:story.text});
  assert.equal(read.type,'document');
  assert.deepEqual(doc.facts,read.doc.facts);
  const turns=[];
  for(const q of story.questions){
    const rules=R.ask(doc,state,q);
    const reply=await client.call({type:'ask',question:q,reader:'graph',mode:'template'});
    turns.push({rules:summary(doc,rules),worker:summary(read.doc,reply.answer)});
  }
  return {turns,admitted:read.doc.neural.admitted,records:doc.facts.length};
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const distinct=a=>[...new Set(a)];
const sorted=a=>distinct(a).sort((x,y)=>x-y);
function compare(a,t){
  const expected=t.sentences||[],actual=a.evidence.map(f=>f.sentence);
  const answer=t.action==='ANSWER',received=a.action==='ANSWER';
  const action=a.action===t.action;
  const subject=!t.subject||a.subject===t.subject;
  const value=a.value===String(t.value??'');
  const candidates=t.action!=='CLARIFY'||(t.candidates||[]).every(x=>a.candidates.includes(x));
  const relation=!answer||a.relation===t.relation;
  const content=action&&subject&&value&&candidates&&relation;
  const proof=!answer||received&&same(sorted(actual),sorted(expected));
  const ordered=!answer||received&&same(distinct(actual),distinct(expected));
  const exact=content&&proof;
  const failure=exact?'':!action?'action':!subject?'subject':!value?'value':!candidates?'candidates':!relation?'relation':'proof';
  return {exact,failure,action,content,ordered:ordered&&content,proof,answer,received};
}
function counts(){
  return {turns:0,correctAction:0,content:0,exact:0,orderedExact:0,answerable:0,answered:0,correctAnswers:0,
    proofOnlyFailures:0,falseAnswers:0,unnecessaryClarification:0,missedAmbiguity:0,correctAbstention:0,
    abstainExpected:0,failuresByField:{},failuresByReason:{},confusion:{}};
}
function increment(map,key){map[key]=(map[key]||0)+1}
function add(c,x,a,t){
  c.turns++;c.correctAction+=+x.action;c.content+=+x.content;c.exact+=+x.exact;
  c.orderedExact+=+x.ordered;c.answerable+=+x.answer;c.answered+=+x.received;
  c.correctAnswers+=+(x.answer&&x.exact);
  c.proofOnlyFailures+=+(x.content&&!x.proof);
  c.falseAnswers+=+(x.received&&!x.exact);
  c.unnecessaryClarification+=+(a.action==='CLARIFY'&&t.action!=='CLARIFY');
  c.missedAmbiguity+=+(a.action!=='CLARIFY'&&t.action==='CLARIFY');
  if(['UNKNOWN','UNSUPPORTED'].includes(t.action)){
    c.abstainExpected++;c.correctAbstention+=+x.exact;
  }
  if(x.failure){
    increment(c.failuresByField,x.failure);
    increment(c.failuresByReason,a.reason||'other');
  }
  increment(c.confusion,t.action+' -> '+a.action);
}
function evaluate(labels,predictions){
  const system=()=>({...counts(),completeDialogue:0,relations:Object.create(null),actions:Object.create(null)});
  const systems={rules:system(),worker:system()};
  const pair={both:0,neither:0,rulesOnly:0,workerOnly:0};
  const traces=[];
  let extracted=0,admitted=0;
  const names=new Set();
  for(const [i,p] of labels.entries()){
    assert.ok(!names.has(p.id),'Repeated story ID');names.add(p.id);
    const result=predictions[i];
    extracted+=result.records;admitted+=result.admitted.length;
    const complete={rules:true,worker:true};
    for(const [j,t] of p.turns.entries()){
      assert.ok(['ANSWER','UNKNOWN','CLARIFY','UNSUPPORTED'].includes(t.action),'Bad turn action');
      if(t.action==='ANSWER'){
        assert.ok(Array.isArray(t.sentences)&&t.sentences.length&&t.sentences.every(x=>Number.isInteger(x)&&x>0),
                  'An answer requires 1-based evidence sentences.');
      }
      const row={id:p.id,turn:j+1,question:t.question,gold:{action:t.action,subject:t.subject,
        relation:t.relation,value:t.value,sentences:t.sentences,candidates:t.candidates}};
      for(const [key,c] of Object.entries(systems)){
        const a=result.turns[j][key];
        const x=compare(a,t);
        const relation=t.relation||'(unspecified)';
        add(c,x,a,t);add(c.relations[relation]??=counts(),x,a,t);add(c.actions[t.action]??=counts(),x,a,t);
        if(!x.exact)complete[key]=false;
        row[key]={...a,exact:x.exact,failure:x.failure};
      }
      const r=row.rules.exact,w=row.worker.exact;
      pair[r&&w?'both':r?'rulesOnly':w?'workerOnly':'neither']++;
      traces.push(JSON.stringify(row));
    }
    for(const k of Object.keys(systems))systems[k].completeDialogue+=+complete[k];
  }
  return {systems,pair,extracted,admitted,traces};
}
function mock(){
  const answer={action:'ANSWER',relation:'lives_in',subject:'Kim',value:'Rome',sentences:[2]};
  return [{id:'fixture',text:'Lina trusts Kim. Kim lives in Rome.',turns:[
    {question:'Where does Kim live?',...answer},
    {question:'Where does the person Lina trusts live?',...answer,sentences:[1,2]},
    {question:'How old is Kim?',action:'UNKNOWN',subject:'Kim',relation:'age',value:'',sentences:[]},
    {question:'Thanks.',action:'UNSUPPORTED',subject:'',relation:'',value:'',sentences:[]}
  ]}];
}
function parse(bytes){
  const s=bytes.toString('utf8').replace(/^\uFEFF/,'').trim();
  let parsed;
  try{parsed=JSON.parse(s)}
  catch{parsed=s.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line))}
  const rows=Array.isArray(parsed)?parsed:parsed.stories||parsed.rows||[parsed];
  assert.ok(rows.length&&rows.every(p=>typeof p.text==='string'&&p.id!=null&&Array.isArray(p.turns)&&
    p.turns.length&&p.turns.every(t=>typeof t.question==='string')),'Invalid panel');
  return rows;
}
async function run(bytes,smoke=false){
  const labels=parse(bytes),model=fs.readFileSync(path.join(modelDir,'int8.bin'));
  const manifest=JSON.parse(fs.readFileSync(path.join(modelDir,'exports.json')));
  assert.equal(sha(model),manifest.int8.sha);
  const client=workerClient(model,fs.readFileSync(path.join(here,'kernels.wasm')));
  const predictions=[];
  let ready;
  try{
    ready=await client.call({type:'init'});
    assert.match(ready.model,/5M/);assert.equal(ready.precision,'INT8');
    const inputs=labels.map(p=>({text:p.text,questions:p.turns.map(t=>t.question)}));
    for(const raw of inputs)predictions.push(await infer(client,raw));
  }finally{
    await client.stop();
  }
  const {traces,...metrics}=evaluate(labels,predictions);
  const archive=zlib.gzipSync(traces.join('\n')+'\n',{level:6});
  const out={schema:'independent-2.0',stories:labels.length,turns:traces.length,sourceSha256:sha(bytes),
    model:'5m-11',weightsSha256:sha(model),worker:ready,node:process.version,
    scripts:Object.fromEntries(scripts.map(s=>[s,sha(fs.readFileSync(path.join(here,s)))])),
    traceSha256:sha(archive),...metrics};
  if(smoke){
    for(const c of Object.values(out.systems))assert.equal(c.exact,traces.length);
    const t=labels[0].turns[1],a=predictions[0].turns[1].worker;
    assert.equal(compare(a,{...t,sentences:[2]}).failure,'proof');
    assert.equal(compare(a,{...t,sentences:[2,1]}).ordered,false);
    assert.equal(compare(a,{...t,sentences:[2,1]}).exact,true);
    assert.equal(compare(a,{...t,subject:'Lina'}).failure,'subject');
  }else{
    const dest=path.join(root,'results');
    fs.mkdirSync(dest,{recursive:true});
    fs.writeFileSync(path.join(dest,'independent.jsonl.gz'),archive);
    fs.writeFileSync(path.join(dest,'independent.json'),JSON.stringify(out,null,2)+'\n');
  }
  return out;
}
async function main(args){
  const smoke=args.length===1&&args[0]==='--self-test';
  assert.ok(smoke||args.length===2&&args[0]==='--input','Use --self-test or --input PATH');
  const out=await run(smoke?Buffer.from(JSON.stringify(mock())):fs.readFileSync(args[1]),smoke);
  console.log(smoke?'Temporary mock fixture':'Independent panel',out.stories,'stories',out.turns,'turns',out.pair);
  for(const [k,v] of Object.entries(out.systems)){
    console.log(k,v.correctAction,v.content,v.exact,v.falseAnswers,v.completeDialogue);
    for(const [name,c] of Object.entries(v.relations))console.log(' ',name,c.exact,'/',c.turns,c.failuresByField);
  }
}
if(isMainThread&&require.main===module)main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1});
module.exports={run,parse,compare,evaluate};
