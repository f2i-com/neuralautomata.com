import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createBoard,fields,askAbout} from '../story/board.mjs';
import {statement,reply,supports} from '../story/reply.mjs';
import {reason,initialPlan} from './reason.mjs';
import {questions,fresh} from './challenge.mjs';

const worlds=24;
const names=['Mira','Tara','Leo','Ava','Eden','Ruby','Sami','Orla'];
const values={
  city:['Perth','Wellington','Hobart','Berlin','Seoul','Tokyo','Lisbon','Darwin'],
  instrument:['cello','flute','clarinet','harp','drums','violin','organ','piano'],
  job:['teacher','baker','farmer','chef','potter','lawyer','writer','pilot'],
  hobby:['drawing','reading','knitting','running','painting','cycling','baking','chess'],
  pet:['hamster','dog','rabbit','bird','pony','turtle','cat','parrot']
};
const rows=[];
let seed=715091;
function shuffle(list){
  const copy=list.slice();
  for(let i=copy.length-1;i>0;i--){
    seed=seed*16807%2147483647;
    const j=seed%(i+1);
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
for(let world=0;world<worlds;world++){
  const board=await createBoard();
  const people=['Mira',...shuffle(names.slice(1))];
  const facts=[];
  for(const relation of fields){
    const candidates=relation==='friend'?[...people.slice(1),people[0]]:shuffle(values[relation]);
    people.forEach((subject,i)=>facts.push({subject,relation,value:candidates[i]}));
  }
  for(const item of shuffle(facts)){
    const {items}=board.preview(statement(item));
    assert.equal(items.length,1,statement(item));
    board.commit([0]);
  }
  board.load(JSON.parse(JSON.stringify(board.save())));
  assert.equal(board.recent().length,0);
  async function score(set,prompt,depth,field){
    const subject=people[depth-1];
    const target=facts.find(f=>f.subject===subject&&f.relation===field);
    const baseline=await reply(board,prompt);
    const direct=await reply(board,askAbout(target));
    const out=await reason(board,prompt);
    const expected=people.slice(1,depth).concat(target.value);
    const trace=out?.steps.map(s=>s.value)??[];
    const exact=!!out&&supports(out,target)&&trace.length===depth&&out.steps.every((s,i)=>
      s.subject===people[i]&&s.value===expected[i]&&s.relation===(i===depth-1?field:'friend'));
    rows.push({world,set,prompt,depth,field,expected,trace,
      baseline:supports(baseline,target),direct:supports(direct,target),
      baselineKind:baseline.kind,kind:out?.kind??'unsupported',exact,
      firstPass:!!initialPlan(prompt)&&exact});
  }
  for(const depth of [2,3,4]){
    for(const relation of fields){
      const subject=people[0]+'’s friend'.repeat(depth-1);
      await score('known',askAbout({subject,relation}),depth,relation);
    }
  }
  if(!world){
    for(const [prompt,depth,field] of questions)await score('unseen',prompt,depth,field);
    const clean=s=>s.toLowerCase().replace(/[‘’]/g,"'").replace(/[?.]$/,'');
    for(const [prompt,depth,field] of fresh){
      if(!rows.some(r=>clean(r.prompt)===clean(prompt)))await score('fresh',prompt,depth,field);
    }
  }
  board.dispose();
}
function summary(part){
  const n=part.length;
  const count=fn=>part.filter(fn).length;
  return {n,baseline:count(r=>r.baseline),baselineUnsupported:count(r=>r.baselineKind==='unsupported'),
    direct:count(r=>r.direct),firstPass:count(r=>r.firstPass),exact:count(r=>r.exact),unsupported:count(r=>r.kind==='unsupported'),
    verified:count(r=>r.kind==='verified'),literal:count(r=>r.kind==='literal')};
}
const known=rows.filter(r=>r.set==='known');
const result={worlds,known:summary(known),byDepth:[2,3,4].map(depth=>summary(known.filter(r=>r.depth===depth))),
  unseen:summary(rows.filter(r=>r.set==='unseen')),fresh:summary(rows.filter(r=>r.set==='fresh')),rows};
console.table({known:result.known,unseen:result.unseen,fresh:result.fresh});
console.table(result.byDepth);
const file=new URL('./results.json',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(result)+'\n');
else assert.deepEqual(result,JSON.parse(readFileSync(file,'utf8')));
