'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),cp=require('node:child_process'),crypto=require('node:crypto');
process.chdir(__dirname);
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const put=(name,value,compact=false)=>{
 const rendered=compact?value.map(row=>JSON.stringify(row)).join('\n')+'\n':JSON.stringify(value,null,2)+'\n';
 if(process.argv.includes('--verify'))assert.equal(crypto.createHash('sha256').update(rendered).digest('hex'),hash(name),name);
 else fs.writeFileSync(name,rendered);
};
const fit=read('fit-report.json');
for(const [f,digest] of Object.entries(fit.sha256))assert.equal(hash(f),digest,f);
for(const [f,digest] of Object.entries(read('../frozen/hashes.json')))assert.equal(hash('../frozen/'+f),digest,f);
const frozenFiles=['fit-report.json','PROTOCOL.md','calibrate.cjs','cutoffs.json','engine.cjs','run.cjs','../tests/blind-contrast.json','../kit28/learning/inputs.json','../kit28/learning/labels.json'];
const lock=Object.fromEntries(frozenFiles.map(f=>[f,hash(f)]));
if(process.argv.includes('--lock')){
 fs.writeFileSync('lock.json',JSON.stringify(lock,null,2)+'\n',{flag:'wx'});
 console.log('Pinned contrast protocol, models, evaluator and test fingerprints.');
 process.exit(0);
}
assert.deepEqual(lock,read('lock.json'));
const inputs=read('../kit28/learning/inputs.json'),labels=read('../kit28/learning/labels.json');
const positive=new Set(['near','distant','exact']);
const tasks=[];
for(const [j,{id,lesson,message}] of inputs.entries()){
 const {band,expectedPersonalAction}=labels[j];assert.equal(id,labels[j].id);
 tasks.push({panel:'kit',id,band,family:id.split('-')[0],renamed:false,shots:1,expected:expectedPersonalAction,
             approved:[{phrase:lesson.phrase,primary:lesson.action}],message});
}
function add(panel,family,primary,lessons,probes,shots,renamed=false){
 const approved=lessons.slice(0,shots).map(phrase=>({phrase,primary}));
 for(const [band,message] of Object.entries(probes)){
  tasks.push({panel,family,renamed,shots,band,expected:positive.has(band)?primary:null,approved,message});
 }
}
// Independent sessions. All teaching examples are available in the same order.
for(const row of read('transfer.json'))for(const n of [1,3,5])add('transfer',row.family,row.primary,row.lessons,row.probes,n,row.renamed);
const own=read('fit.json').concat(read('validation.json'));
const trained=new Set(own.flatMap(row=>[...row.lessons,...Object.values(row.probes)]).map(t=>t.toLowerCase().trim()));
for(const [j,{phrase,primary,near,distant,contrast}] of read('../tests/blind-contrast.json').entries()){
 for(const t of [phrase,primary,near,distant,contrast])assert.equal(typeof t,'string');
 add('independent','blind-'+(j+1),primary,[phrase],{near,distant,contrast},1);
}
for(const r of tasks){
 assert(!trained.has(r.message.toLowerCase().trim()),'training and probe coincide');
 assert(!r.approved.some(l=>trained.has(l.phrase.toLowerCase().trim())),'training and lesson coincide');
}
const kettle=[{phrase:'The copper kettle sings',primary:'celebrate'},{phrase:'The copper kettle leaks',primary:'empathise'}];
for(const shots of [1,2])for(const [message,target] of [
 ['The copper kettle sings','celebrate'],['The copper kettle is singing','celebrate'],
 ['The copper kettle leaks',shots===2?'empathise':null],['The copper kettle is leaking',shots===2?'empathise':null],
 ['The copper kettle is boiling',null],['The copper kettle broke',null],
 ['Mira said “The copper kettle sings”',null],['The copper kettle might sing',null]
])tasks.push({panel:'sequence',family:'copper',band:'checkpoint',shots,expected:target,approved:kettle.slice(0,shots),message});
function execute(version){
 const input=JSON.stringify(tasks.map(({message,approved})=>({approved,message})));
 return JSON.parse(cp.execFileSync(process.execPath,['engine.cjs',version],{input,maxBuffer:48*1024*1024}));
}
const before=execute('frozen'),after=execute('trial');
const records=tasks.map((task,i)=>{
 const old=before[i],now=after[i];
 const out={...now.choices,rawWeights:old.raw,frozenGate:old.gated,frozenApp:old.personalAction,
            wording:now.proposal,application:now.personalAction};
 const {models,scores,choices,overlap,...controller}=now;
 return {...task,overlap,old,controller,out,models,scores};
});
function measure(rows,decide){
 let tp=0,miss=0,wrong=0,fp=0,tn=0;
 for(const row of rows){
  const target=row.expected,p=decide(row);
  if(target===null)p===null?tn++:fp++;
  else if(p===target)tp++;
  else if(p===null)miss++;
  else wrong++;
 }
 const n=rows.length;
 return {n,correct:tp+tn,positives:tp+miss+wrong,negatives:fp+tn,tp,miss,wrong,fp,used:tp+wrong+fp,
         abstentions:tn+miss,coverage:n?+((tp+wrong+fp)/n).toFixed(4):null,accuracy:n?+((tp+tn)/n).toFixed(4):null};
}
const table=rows=>Object.fromEntries(Object.keys(rows[0].out).map(k=>[k,measure(rows,r=>r.out[k])]));
function compact(rows,keys=['frozenApp','application','classification','contrast','hybrid']){
 return {n:rows.length,hits:Object.fromEntries(keys.map(k=>[k,rows.filter(r=>r.out[k]===r.expected).length]))};
}
function split(rows,key,fn){
 return Object.fromEntries(Object.entries(Object.groupBy(rows,key)).map(([k,g])=>[k,fn(g)]));
}
function paired(rows){
 const keys=['frozenApp','application'];
 const families=Object.values(Object.groupBy(rows,r=>r.family));
 const deltas=families.map(group=>group.reduce((t,r)=>t+Number(r.out[keys[1]]===r.expected)-Number(r.out[keys[0]]===r.expected),0));
 let state=11;
 const boot=Array.from({length:2000},()=>{
  let s=0;
  for(let i=0;i<families.length;i++){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   s+=deltas[Math.floor(state/4294967296*families.length)];
  }
  return +(s/rows.length).toFixed(4);
 }).sort((a,b)=>a-b);
 return {families:families.length,improved:deltas.filter(n=>n>0).length,worse:deltas.filter(n=>n<0).length,
  tied:deltas.filter(n=>!n).length,delta:+(deltas.reduce((a,b)=>a+b,0)/rows.length).toFixed(4),interval:[boot[49],boot[1949]]};
}
function panel(rows){
 const seeds={};
 for(const seed of fit.seeds){
  const byName={};
  for(const w of [0,.25,1]){
   const pick=r=>r.models['s'+seed+'_w'+w].primary;
   byName[w]={...measure(rows,pick),distant:measure(rows.filter(r=>r.band==='distant'),pick).tp};
  }
  seeds[seed]=byName;
 }
 const known=rows.filter(r=>r.expected!==null);
 const finalLabelMatches=all=>({n:all.length,frozen:all.filter(r=>r.old.action===r.expected).length,
    current:all.filter(r=>r.controller.action===r.expected).length});
 return {count:rows.length,metrics:table(rows),finalOnPositives:{...finalLabelMatches(known),byBand:split(known,r=>r.band,finalLabelMatches)},byBand:split(rows,r=>r.band,compact),
         byOverlap:split(rows,r=>r.overlap>=.67?'high':r.overlap<.34?'low':'middle',compact),
         byTopic:split(rows,r=>r.family,compact),seeds,paired:paired(rows),
         maskedByRules:rows.filter(r=>r.controller.proposal&&r.controller.personalAction===null).length,
         recovered:rows.filter(r=>r.controller.recovered).length};
}
function operating(rows){
 // One target class per support set. Compute an empirical curve without
 // selecting an operating threshold on the test panels.
 const curves={};
 for(const k of ['lexical','threshold','classification','contrast']){
  const order=rows.toSorted((a,b)=>b.scores[k]-a.scores[k]);
  let tp=0,fp=0;
  const points=[{min:null,tp,fp}];
  for(let i=0;i<order.length;i++){
   const row=order[i],s=row.scores[k];
   if(row.expected)tp++;else fp++;
   if(i+1<order.length&&order[i+1].scores[k]===s)continue;
   points.push({min:s,tp,fp});
  }
  curves[k]=points;
 }
 const positives=rows.filter(r=>r.expected).length,negatives=rows.length-positives;
 const targets=[.25,.5,.75,.9].map(recall=>{
  const matched={};
  for(const [k,points] of Object.entries(curves)){
   const i=points.findIndex(p=>p.tp>=recall*positives),a=points[i-1],b=points[i];
   matched[k]={...b,interpolatedFp:+(a.fp+(b.fp-a.fp)*(recall*positives-a.tp)/(b.tp-a.tp)).toFixed(2)};
  }
  return {recall,matched};
 });
 return {positives,negatives,targets,curves};
}
const pick=key=>records.filter(r=>r.panel===key);
const kit=pick('kit'),transfer=pick('transfer'),blind=pick('independent');
const report={kit:panel(kit),independent:panel(blind),transfer:{},sequence:pick('sequence').map(r=>({
 shots:r.shots,message:r.message,expected:r.expected,old:r.old,controller:r.controller
}))};
const curves={kit:operating(kit),independent:operating(blind)};
for(const shots of [1,3,5]){
 const plain=transfer.filter(r=>r.shots===shots&&!r.renamed),renamed=transfer.filter(r=>r.shots===shots&&r.renamed);
 report.transfer[shots]={plain:panel(plain),renamed:panel(renamed)};
 curves[shots]=operating([...plain,...renamed].filter(r=>r.band!=='exact'));
}
const forecasts=kit.map(r=>({id:r.id,personalAction:r.controller.personalAction,text:r.controller.text}));
put('predictions.json',forecasts);
put('results.json',report);
put('traces.jsonl',records,true);
put('curves.json',curves);
for(const [key,p] of Object.entries({kit:report.kit,transfer:report.transfer[1].plain,renamed:report.transfer[1].renamed,blind:report.independent})){
 const row=Object.fromEntries(Object.entries(p.metrics).map(([name,m])=>[name,m.correct+'/'+m.n+' fp='+m.fp]));
 console.log(key,row);
}
const score=JSON.parse(cp.execFileSync(process.execPath,['../kit28/learning/score.cjs','predictions.json']));
assert.equal(42-score.errors.length,report.kit.metrics.application.correct);
console.log('Kit misses',score.errors.join(', '));
