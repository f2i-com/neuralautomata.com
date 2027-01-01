// Hold out the generated test split until after threshold selection. Compare
// actionable profile frames on a common schema. Also measure the raw encoder
// on its richer labels, including non-profile modalities and literal slots.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadParser} from './runtime.mjs';
import {prepare,workspace} from '../reader.mjs';
// Frozen 6.4 language replay. The scoring contract stays identical.
import {prepare as baseline,workspace as prior} from '../../v64/reader.mjs';

const dir=resolve(process.argv[2]);
const read=p=>readFileSync(resolve(dir,p),'utf8');
const write=(name,s)=>writeFileSync(resolve(dir,name),s,{flag:'wx'});
const hash=s=>createHash('sha256').update(s).digest('hex');
const reader=read('reader.json'),runtime=loadParser(JSON.parse(reader));
const ref=JSON.parse(read('reference.json'));
assert(runtime.available);
assert.equal(hash(reader),ref.sha256);
assert.equal(hash(readFileSync(new URL('reader.json',import.meta.url))),ref.sha256,'Install the selected model first');
assert(!existsSync(resolve(dir,'parser-summary.json')),'Use a fresh output directory for evaluation');
const rows=split=>{
  const s=read(split+'.jsonl');
  assert.equal(hash(s),ref.metadata.data[split]);
  return s.trim().split('\n').map(line=>JSON.parse(line));
};
const fold=s=>(s||'').normalize('NFC').toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim();
const earlier=new Set([...rows('train'),...rows('dev')].map(r=>fold(r.text)));
const cases=rows('test');
const stats=()=>({tested:0,correct:0,accepted:0,correctAccepted:0,abstained:0,falsePresent:0,unsafeControls:0,
  slot:{correct:0,predicted:0,gold:0},confusion:{}});
const arms={old:stats(),rules:stats(),learned:stats(),combined:stats()};
const summary={testHash:ref.metadata.data.test,model:ref.sha256,testRows:cases.length,uniqueText:new Set(cases.map(c=>c.text)).size,
  overlappingText:0,neural:stats(),profiles:arms};
const logs=[];
function confuse(s,task,expected,predicted){
  const actual=((s.confusion[task]??={})[expected]??={});
  actual[predicted]=(actual[predicted]||0)+1;
}
function entityStats(slot,actual,gold){
  const positions=rows=>rows.filter(r=>['person','actor','recipient'].includes(r.role)).map(r=>[r.role,r.start,r.end].join(':'));
  const ref=positions(gold),guess=positions(actual);
  slot.predicted+=guess.length;slot.gold+=ref.length;
  slot.correct+=guess.filter(x=>ref.includes(x)).length;
}
function update(s,correct,accepted){
  s.tested++;
  s.correct+=Number(correct);
  s.accepted+=Number(accepted);
  s.correctAccepted+=Number(correct&&accepted);
  s.abstained+=Number(!accepted);
}
function profileGold(row){
  const {request,field,modality,polarity,correction}=row.frame;
  if(!['claim','query'].includes(request)||modality!=='current'||polarity!=='positive')return null;
  const person=row.spans.find(r=>r.role==='person');
  if(!person||/^(he|she|they)$/i.test(person.text))return null;
  const subject=/^(i|my|me)$/i.test(person.text)?'you':fold(person.text);
  return {request,field,subject,value:fold(row.spans.find(r=>r.role==='value')?.text),
    correction:correction==='yes',person};
}
const oldWorkspace=await prior(),w=await workspace();
async function predicted(arm,row){
  const old=arm==='old',agent=old?oldWorkspace:w,prepareTurn=old?baseline:prepare;
  const options={parserOff:arm==='rules',rulesOff:arm==='learned'};
  const items=agent.preview(row.text,0,options).items;
  agent.reject();
  if(items.length===1){
    const [item]=items;
    return {request:'claim',field:item.relation,subject:fold(item.subject),value:fold(item.value),correction:Boolean(item.correction),
      via:item.via||arm};
  }
  const t=await prepareTurn({question:row.text,history:[]},'C',options);
  const plan=t.plan;
  if(!['unknown','verified'].includes(t.status)||plan.relations?.length!==1||!plan.anchor||plan.type!=='fact')return null;
  return {request:'query',field:plan.relations[0],subject:fold(plan.anchor),value:'',correction:false,via:t.parser?.via||arm};
}
function personSlot(text,f){
  if(!f)return [];
  const list=[...text.matchAll(/[\p{L}\p{M}’'-]+/gu)];
  const parts=f.subject.split(' ').length;
  for(let j=0;j<=list.length-parts;j++){
    const start=list[j].index,group=list.slice(j,j+parts).map(r=>r[0]).join(' ').replace(/[’']s$/i,'');
    if(f.subject==='you'?/^(?:I|my|me)$/i.test(group):fold(group)===f.subject)
      return [{role:'person',start,end:start+group.length}];
  }
  return [];
}
for(const [i,row] of cases.entries()){
  const {text,frame:target}=row;
  const overlap=earlier.has(fold(text));
  if(overlap)summary.overlappingText++;
  const {frame:f}=runtime.infer(text);
  const spans=Object.entries(f.groups).flatMap(([role,list])=>list.map(r=>({role,...r}))).sort((a,b)=>a.start-b.start);
  const exact=Object.keys(target).every(k=>f[k]===target[k])&&spans.length===row.spans.length&&
    spans.every((r,j)=>['role','start','end'].every(k=>r[k]===row.spans[j][k]));
  const ns=summary.neural;
  update(ns,exact,f.accepted);
  entityStats(ns.slot,spans,row.spans);
  for(const k of Object.keys(target))confuse(ns,k,target[k],f[k]);
  const gold=profileGold(row);
  const control=!gold&&!(target.request==='query'&&target.action==='clarify');
  if(control){
    ns.unsafeControls++;
    ns.falsePresent+=Number(f.accepted&&f.request==='claim'&&f.modality==='current'&&f.polarity==='positive');
  }
  const output={i,text,overlap,target:row.frame,gold,exact,learnedSlots:f.spans,confidence:f.confidence,accepted:f.accepted,profile:{}};
  if(gold||control)for(const [name,s] of Object.entries(arms)){
    const pred=await predicted(name,row);
    const slots=personSlot(text,pred);
    const correct=gold?Boolean(pred&&Object.entries(pred).every(([k,v])=>k==='via'||gold[k]===v)
      &&slots.some(r=>r.start===gold.person.start&&r.end===gold.person.end)):!pred;
    output.profile[name]={pred,correct};
    if(gold){
      update(s,correct,!!pred);
      entityStats(s.slot,slots,[gold.person]);
      for(const k of ['field','request','correction'])confuse(s,k,String(gold[k]),pred?String(pred[k]):'abstained');
    }else{
      s.unsafeControls++;
      s.falsePresent+=Number(pred?.request==='claim');
    }
  }
  logs.push(output);
}
for(const s of [summary.neural,...Object.values(arms)]){
  const p=s.slot;
  p.f1=2*p.correct/(p.predicted+p.gold);
  s.coverage=s.accepted/s.tested;
  console.log(s.tested,s.correct,s.accepted,s.correctAccepted,p.f1,s.falsePresent,s.unsafeControls);
}
write('parser-rows.jsonl',logs.map(r=>JSON.stringify(r)).join('\n')+'\n');
write('parser-summary.json',JSON.stringify(summary,null,2)+'\n');
