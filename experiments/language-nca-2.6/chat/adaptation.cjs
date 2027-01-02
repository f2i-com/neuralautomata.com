// Development interventions. Evaluate the shipped worker before and after actual updates.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {start,respond}=require('./runtime.cjs');
const lessons=[
 ['the lantern turned blue','celebrate'],['all circuits humming','celebrate'],
 ['copper kettle day','empathise'],['the rain came back','empathise'],
 ['fold the sails','close'],['the last train left','close'],
 ['fresh page open','greet'],['red balloon incoming','greet']
].map(([phrase,primary])=>({phrase,primary}));
const far=['the lamp changed colour','everything runs smoothly','a day for hot tea','wet weather again',
 'pack up the boat','the railway is quiet','an empty sheet','a scarlet shape floats closer'];
const profile=ChatProfiles.presets[0];
function measure(examples){
 const x=examples.map(({message,gold})=>{
  const run=(samples)=>{
   const {primary,plan}=respond({profile,history:[],lessons:samples,memories:[]},{message});
   return [primary,plan.adapter.used,Number(plan.adapter.similarity.toFixed(4))];
  };
  const before=run([]),after=run(lessons);
  return {message,gold,before:before[0],after:after[0],used:after[1],similarity:after[2]};
 });
 return {n:x.length,before:x.filter(t=>t.before===t.gold).length,after:x.filter(t=>t.after===t.gold).length,
  applied:x.filter(t=>t.used).length,rows:x};
}
function adapter(){
 const results={};
 for(const [k,fn] of Object.entries({
  original:p=>p,
  formatting:p=>p.toUpperCase()+'!',
  extension:p=>p+' today',
  reorder:p=>p.split(' ').reverse().join(' '),
  paraphrase:(_,i)=>far[i],
  negated:p=>'not '+p,
  distractor:p=>'I was checking on '+p.split(' ')[0],
  negativePrefix:p=>'hardly '+p,
  conditionalPrefix:p=>'supposing '+p
 })){
  results[k]=measure(lessons.map((t,i)=>({message:fn(t.phrase,i),gold:['negated','distractor','negativePrefix','conditionalPrefix'].includes(k)?'acknowledge':t.primary})));
 }
 return results;
}
async function worlds(){
 const names=['Mira','Orla','Noor','Félix','Ravi','Davi','Bao','Inès','Edda','Lance','Álvaro','Jo Park'];
 const cities=['Leeds','Sydney','Darwin','Perth','Berlin','Tokyo','Dublin','Quito','Bath','Lima','York','San Juan'];
 const links=['trusts','follows','helps'];
 const out=[];
 for(let n=1;n<=6;n++)for(let i=0;i<12;i++){
  const app=await start(),d=app.dispatch,at=j=>names[(i+j)%names.length];
  const facts=[];
  let subject=at(0);
  for(let j=1;j<n;j++){
   const verb=links[(i+j)%links.length];
   facts.push(at(j-1)+' '+verb+' '+at(j)+'.');
   subject='the person '+subject+' '+verb;
  }
  const question='Where does '+subject+' live?',old=cities[i],city=cities[(i+5)%12];
  facts.push(at(n-1)+' lives in '+old+'.');
  facts.push(at(n)+' lives in '+cities[(i+1)%12]+'.');
  facts.push('Maybe '+at(n-1)+' lives in Prague.');
  facts.push('“I live in Rome.”');
  let s=await d({type:'teachText',text:facts.join('\n')});
  assert.equal(s.pending.length,n+1);assert.equal(s.lessons.length,0);
  const ask=async()=>{const r=(await d({type:'ask',message:question})).history.at(-1);return {primary:r.primary,values:r.values,links:(r.plan.claims||[]).length}};
  const initial=await ask();
  for(const p of s.pending)s=await d({type:'approve',id:p.id});
  const approved=await ask();
  s=await d({type:'correct',id:s.memories[n-1].id,value:city});
  const corrected=await ask();
  s=await d({type:'forget',id:s.memories.at(-1).id,removeSource:true});
  const forgotten=await ask();
  assert.equal(initial.primary,'abstain');assert.equal(forgotten.primary,'abstain');
  assert.equal(approved.links,n);assert.equal(corrected.links,n);
  assert.deepEqual(approved.values,[old]);assert.deepEqual(corrected.values,[city]);assert.equal(s.lessons.length,0);
  out.push({question,facts,n,old,city,initial,approved,corrected,forgotten});app.close();
 }
 return out;
}
(async()=>{
 const data={lessons,adapter:adapter(),worlds:await worlds()},file=path.join(__dirname,'results/adaptation.json');
 for(const [k,x] of Object.entries(data.adapter))console.log(k,x.before,x.after,x.applied);
 console.log('Reviewed chains',data.worlds.length);
 if(process.argv.includes('--verify'))assert.deepEqual(data,require(file));
 else fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1});
