'use strict';
const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto');
process.chdir(__dirname+'/..');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const {respond}=require('../chat/runtime.cjs');
const sealed=['PROTOCOL.md','meaning/features.cjs','meaning/train.py','meaning/train.json','meaning/validation.json','meaning/social.json','meaning/source.json','meaning/pairs.json','eval/study.cjs','eval/baseline.cjs','eval/legacy.json',...fs.readdirSync('chat').filter(s=>s.endsWith('.js')&&s!=='app.js').map(s=>'chat/'+s),...fs.readdirSync('frozen').map(f=>'frozen/'+f)];
const checks=Object.fromEntries(sealed.map(t=>[t,hash(t)]));
checks['expected']='70178f3dabd7a5fe3c7da943a4fd03f012cd3780a1991ea2da39014cd84996c3';
if(process.argv.includes('--freeze')){
 fs.writeFileSync('eval/lock.json',JSON.stringify(checks,null,2)+'\n',{flag:'wx'});
 process.exit(0);
}
assert.deepEqual(checks,require('./lock.json'));
assert.equal(hash('eval/holdout.json'),checks.expected);
const {load}=require('../meaning/embed.cjs');
const rates=rows=>{
 const x={};
 for(const k of ['near','far','opposite','context','unrelated','all']){
  const group=rows.filter(r=>k==='all'||r.kind===k),s={n:group.length};
  for(const slot of ['baseline','raw','proposed','used','multi','lexical','cosineOnly','guarded'])s[slot]=group.filter(r=>r[slot]===r.expected).length;
  x[k]=s;
 }
 return x;
};
function run(name,items){
 const data=load(name),encode=t=>{const x=data.get(t);assert.ok(x,t);return x};
 const lessons=items.map((r,i)=>({id:'l'+i,phrase:r.lesson||r.phrase,primary:r.action||r.primary}));
 const probes=items.flatMap((r,index)=>['near','far','opposite','context','unrelated'].map(kind=>({index,kind,message:r[kind]||(kind==='far'?r.distant:kind==='opposite'?r.contrast:null)})).filter(x=>x.message));
 const input=probes.map(({index,message})=>({phrase:lessons[index].phrase,primary:lessons[index].primary,message}));
 const baseline=JSON.parse(cp.execFileSync(process.execPath,['eval/baseline.cjs'],{input:JSON.stringify(input),maxBuffer:32e6}));
 const s={history:[],memories:[],profile:ChatProfiles.presets[0],patterns:[],encode};
 const states=new Map();
 const predict=(list,message)=>{
  let id=list.map(l=>l.id).join('|'),state=states.get(id);
  if(!state){
   state={...s,lessons:list,adaptive:Continual.empty()};
   Continual.refresh(state,{social:[],language:[]});states.set(id,state);
  }
  return respond(state,{message,semantic:true});
 };
 return probes.map(({index,kind,message},i)=>{
  const l=lessons[index],lesson=l.phrase,action=l.primary;
  const {cosine,dice,score,veto}=ChatMeaning.compare(lesson,message,encode);
  const a=predict([l],message),adapter=a.plan.adapter;
  const batch=lessons.slice(8*Math.floor(index/8),8*Math.floor(index/8)+8);
  const multi=predict(batch,message).plan.adapter;
  const expected=kind==='near'||kind==='far',c=PairWeights.cutoffs;
  return {index,kind,lesson,action,message,expected,cosine,dice,score,veto,baseline:baseline[i].used,
    lexical:dice>=c.lexical,cosineOnly:cosine>=c.cosine,raw:score>=c.raw,guarded:!veto&&score>=c.head,
    proposed:!!adapter?.primary,used:adapter?.used===true,baselineText:baseline[i].text,text:a.text,
    multi:multi?.used===true&&(!expected||multi.sourceId===l.id),multiWrong:multi?.used===true&&multi.sourceId!==l.id,
    source:a.plan.selectedBy};
 });
}
const sets={blind:run('holdout',require('./holdout.json')),legacy:run('legacy',require('./legacy.json'))};
const out={sets,bytes:fs.statSync('chat/context-weights.js').size,cutoffs:PairWeights.cutoffs};
const rows=sets.blind;
const summary={blind:rates(rows),legacy:rates(sets.legacy)};
let seed=29;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const deltas=Array.from({length:40},(_,j)=>rows.filter(r=>r.index===j).reduce((s,r)=>s+Number(r.used===r.expected)-Number(r.baseline===r.expected),0)/5);
const reps=Array.from({length:2000},()=>deltas.reduce(s=>s+deltas[Math.floor(rand()*40)]/40,0)).sort((a,b)=>a-b);
summary.interval=[reps[49],reps[1949]];
for(const [file,result] of [['study',out],['summary',summary]]){
 const path='results/'+file+'.json';
 if(process.argv.includes('--verify')){
  const round=x=>JSON.stringify(x,(_,v)=>typeof v==='number'?+v.toFixed(6):v);
  assert.equal(hashText(round(result)),hashText(round(JSON.parse(fs.readFileSync(path)))));
 }else fs.writeFileSync(path,JSON.stringify(result,null,2)+'\n');
}
function hashText(x){return crypto.createHash('sha256').update(x).digest('hex')}
console.table(summary.blind);
console.log('paired interval',summary.interval,'legacy',summary.legacy.far);
