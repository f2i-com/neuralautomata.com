// Paired stories. The same frozen model writes both versions of every answer.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createBoard,askAbout,fields} from './board.mjs';
import {check,statement,supports,unknown} from './reply.mjs';
import {answer,params} from '../recurrent/model.mjs';
import {question} from '../prose/read.mjs';
import {challenge} from './challenge.mjs';

const worlds=72;
const names='Arlo Cleo Selma Zuri Paolo Luca Nola Orla Myra Anya Tessa Bren'.split(' ');
const values={
  city:['Lima','Quito','Riga','Porto','Bern','Boston'],
  job:['teacher','pilot','baker','chef','dentist','artist'],
  instrument:['cello','oboe','guitar','piano','flute','violin'],
  hobby:['drawing','chess','cycling','reading','painting','baking'],
  pet:['dog','rabbit','cat','parrot','turtle','hamster'],
  friend:['Amos','Kira','Yuri','Evan','Iris','Enzo']
};
const shuffled=(a,rand)=>{
  a=a.slice();
  for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]]}
  return a;
};
const measure=(list,f)=>{const t=performance.now(),out=f();list.push(performance.now()-t);return out};
const timing={alone:[],supplied:[],lookup:[],store:[]};
const counts=()=>({right:0,wrong:0,wait:0});
const groups=Object.fromEntries(['short','long','far','corrected','reopened','unknown','missing','stale','wrong'].map(id=>[id,
  {n:0,alone:counts(),supplied:counts(),checked:{...counts(),verified:0,literal:0,clarify:0},example:null}]));
const changed={alone:0,supplied:0,checked:0};
const rows=[];
function grade(out,expected){
  if(unknown(out)||out.kind==='clarify')return expected?'wait':'right';
  return supports(out,expected)?'right':'wrong';
}
for(let world=0;world<worlds;world++){
  let state=361927+world*104729;
  const rand=n=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)%n};
  const people=shuffled(names,rand);
  const target={subject:people[0],relation:fields[world%6]};
  const alternatives=shuffled(values[target.relation],rand);
  const first={...target,value:alternatives[0]},update={...target,value:alternatives[1]};
  const foil={subject:people[1],relation:target.relation,value:alternatives[2]};
  const pool=shuffled(people.slice(0,6).flatMap(subject=>fields.filter(f=>f!==target.relation)
    .map(relation=>({subject,relation,value:values[relation][rand(6)]}))),rand);
  const short=shuffled([first,foil,...pool.slice(0,4)],rand);
  const long=shuffled([...short,...pool.slice(4,10)],rand);
  const far=[first,foil,...pool.slice(0,16)];
  const absent={subject:people[8],relation:fields[rand(6)]};
  const wording=Math.floor(world/6)%3;
  async function trial(id,source,q,expected){
    const board=await createBoard();
    // Supply only the human-facing prose to the store. A scripted reviewer
    // approves each known fixture in order, including its explicit revision.
    for(const fact of source){
      const {items}=board.preview(statement(fact));
      assert.equal(items.length,1,statement(fact));
      const {subject,relation,value}=items[0];
      assert.deepEqual({subject,relation,value},fact);
      board.commit([0]);
    }
    if(id==='reopened'){
      const serialized=JSON.stringify(board.save());
      timing.store.push(Buffer.byteLength(serialized));
      board.load(JSON.parse(serialized));
    }
    const prompt=askAbout(q);
    assert.deepEqual(question(prompt),q,prompt);
    const t=performance.now();
    const {current}=await board.lookup(q);
    timing.lookup.push(performance.now()-t);
    assert.deepEqual(current,expected);
    const record=id==='missing'?null:id==='stale'?first:id==='wrong'?foil:current;
    const input={...q,story:board.recent(),wording};
    const alone=measure(timing.alone,()=>answer({...input,record:null}));
    const supplied=measure(timing.supplied,()=>answer({...input,record}));
    const checked=check(q,supplied,record,(await board.lookup(q)).current);
    const g=groups[id];g.n++;
    const output={alone,supplied,checked},grades={};
    for(const key of Object.keys(output)){
      grades[key]=grade(output[key],expected);
      g[key][grades[key]]++;
    }
    g.checked[checked.kind]++;
    const example={question:prompt,expected:expected?statement(expected):'Unknown',record:record?statement(record):'None',
      alone:alone.text,supplied:supplied.text,checked:checked.text};
    if(!g.example||(!g.exampleFailed&&grades.supplied==='wrong')){
      g.example=example;g.exampleFailed=grades.supplied==='wrong';
    }
    rows.push({world,id,wording,grades,...example});
    board.dispose();
    return grades;
  }
  const initial=await trial('short',short,target,first);
  await trial('long',long,target,first);
  await trial('far',far,target,first);
  const revised=short.concat(update);
  const final=await trial('corrected',revised,target,update);
  for(const name of Object.keys(changed))if(initial[name]==='right'&&final[name]==='right')changed[name]++;
  await trial('reopened',revised,target,update);
  await trial('unknown',short,absent,null);
  await trial('missing',revised,target,update);
  await trial('stale',revised,target,update);
  await trial('wrong',revised,target,update);
}
function median(a){return +a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)].toFixed(4)}
const latency={aloneMs:median(timing.alone),suppliedMs:median(timing.supplied),lookupMs:median(timing.lookup),
  storeBytes:median(timing.store),weightBytes:readFileSync(new URL('../recurrent/weights.mjs',import.meta.url)).length,
  platform:process.platform+' '+process.arch+' '+process.version};
const result={params,worlds,groups,changed,challenge:challenge(),latency,rows};
const file=new URL('./results.json',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(result,null,2)+'\n');
const baseline=JSON.parse(readFileSync(file,'utf8'));
assert.deepEqual({...result,latency:null},{...baseline,latency:null});
console.table(Object.fromEntries(Object.entries(groups).map(([key,g])=>[key,{alone:g.alone.right,supplied:g.supplied.right,
  wrong:g.supplied.wrong,checked:g.checked.right,wrongAfter:g.checked.wrong,quoted:g.checked.literal,clarify:g.checked.clarify}])));
console.log('Both sides of a change',changed,'Median measurements in this run',latency);
