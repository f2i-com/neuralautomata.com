// Run from the checkout or the extracted Recall kit. --write replaces the
// two clarification tables. Timing is deliberately excluded from the CSVs.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createSession} from './dialogue.mjs';

const people=['Adela Ramos','Linh Võ','Jasper Yu','Kiran Bose','Hana Mori','Leo Díaz','Cleo Ford','Elio Rahman'];
const reporters=['Ravi','Ines','Faye','Sofia','Jonas','Dario','Tomas','Jia'];
const words={
  city:['Fremantle','Colombo','Graz','Santa Fe','La Paz','Busan','Bruges','Leeds'],
  job:['pilot','watchmaker','taxi driver','painter','data analyst','coach','florist','copy editor'],
  preference:['sesame buns','hazelnuts','cherry tart','iced cocoa','jigsaw puzzles','sailboats','glass beads','persimmons'],
  pet:['Rocket','Nimbus','Parsnip','Momo','River','Biscuit','Sorrel','Maple']
};
const topics=Object.keys(words);
const replies=['value','ordinal','named','new_value'];
const seed=721390;
function shuffled(items,state){
  const out=items.slice();
  for(let i=out.length-1;i>0;i--){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const j=Math.floor((i+1)*state/4294967296);
    [out[i],out[j]]=[out[j],out[i]];
  }
  return out;
}
function statement({person,topic},value,form){
  const verb={
    city:[' lives in ',' is based in '],
    job:[' works as a ',' is a '],
    preference:[' likes ',' prefers '],
    pet:[' has a dog called ',' has a dog named ']
  };
  return person+verb[topic][form]+value+'.';
}
function question({person:n,topic},form){
  return {
    city:['Where does '+n+' live?','Where is '+n+' based?'],
    job:['What does '+n+' do for work?','What is '+n+'’s job?'],
    preference:['What does '+n+' like?','What does '+n+' prefer?'],
    pet:['What is '+n+'’s pet called?','What is '+n+'’s pet?']
  }[topic][form];
}
const report=(claim,k)=>claim.sources[k]+(k?' says that ':' says ')+statement(claim,claim.values[k],k);
function reply(claim){
  const {style,winner,truth}=claim;
  if(style==='value')return truth;
  if(style==='ordinal')return winner?'the second one':'the first one';
  return 'Actually, '+statement(claim,truth,0);
}

// Build all assignments before the first prediction. Exactly one of two late
// reports repeats the correction. The other repeats a rejected earlier claim.
function story(i){
  const offset=seed+Math.imul(i,0x9e3779b9);
  const [a,b]=shuffled(people,offset);
  const sources=shuffled(reporters,offset+10000);
  const first=i%4,paired=(i>>2)%2,reverse=(i>>3)%2,winner=(i>>4)%2,style=(i>>5)%4,variant=i>>7;
  const labels=topics.map((topic,j)=>shuffled(words[topic],offset+20000+101*j));
  function make(index){
    const t=paired?first:(first+index)%4;
    const person=index&&paired?b:a;
    const values=labels[t].slice(3*index,3*index+3);
    const mode=replies[(style+index)%4];
    const pick=winner^index;
    const truth=values[mode==='new_value'?2:pick];
    const claim={person,topic:topics[t],sources:sources.slice(index*2,index*2+2),values,
      winner:pick,truth,style:mode,late:index===variant?truth:values[1-pick]};
    // A replay of a third value must be a true confirmation, never an
    // invented report attributed to an original source.
    claim.replay=claim.late===values[0]?report(claim,0):claim.late===values[1]?report(claim,1):
      sources[6]+' says '+statement(claim,truth,0);
    return claim;
  }
  const controls=[a,b].map((person,j)=>{
    const t=(first+2+j)%4;
    return {person,topic:topics[t],value:labels[t][j]};
  });
  const claims=[make(0),make(1)];
  return {i,variant,layout:paired?'two_people':'two_topics',reverse,claims,controls,
    order:reverse?[1,0]:[0,1],sources,mask:i+1};
}
const episodes=Array.from({length:256},(_,i)=>story(i));
const counters=['dialogs','disputes','asked','correct_sources','controls','false_prompts','single_correct',
  'agreement_correct','unknown_correct','uncertainty_preserved','reopened','resolved','reloaded','late_kept',
  'late_prompted','arrival_correct','unrelated_correct','scatter_correct','scatter_unavailable','full_unavailable'];
const fresh=()=>Object.fromEntries(counters.map(k=>[k,0]));
const pending=r=>Array.isArray(r.choices)&&r.choices.length===2;
const prompt=r=>pending(r)&&r.note.includes('?');
const valid=(r,c)=>pending(r)&&r.choices.every(({word,source},k)=>word===c.values[k]&&source===c.sources[k]);
const held=(r,c)=>r.answer==='Disputed'&&prompt(r)&&valid(r,c);
const restored=s=>JSON.parse(JSON.stringify(s));
const trials=[],times=[],sizes=[];
const session=await createSession();
async function send(text){
  const start=performance.now();
  const reply=await session.send(text);
  times.push(performance.now()-start);
  return reply;
}
async function run({i,order,claims,controls,reverse,sources,layout,variant,mask}){
  await session.reset();
  const out=fresh();
  out.dialogs=1;
  const [a,b]=controls;
  await send(statement(a,a.value,variant));
  await send(sources[4]+' says '+statement(b,b.value,0));
  const agree=await send(sources[5]+' says '+statement(b,b.value,1));
  out.controls++;out.false_prompts+=Number(pending(agree));
  out.agreement_correct+=Number((await send(question(b,variant))).answer===b.value);
  for(const c of claims){
    const single=await send(report(c,0));
    out.controls++;out.false_prompts+=Number(pending(single));
    out.single_correct+=Number((await send(question(c,variant))).answer===c.values[0]);
    const second=await send(report(c,1));
    out.disputes++;
    out.asked+=Number(prompt(second));
    out.correct_sources+=Number(valid(second,c));
  }
  // A non-answer cannot choose the first alternative implicitly.
  const deferred=await send('I’m not sure');
  const revisit=await send(question(claims[1],variant));
  out.uncertainty_preserved+=Number(deferred.answer==='Unresolved'&&held(revisit,claims[1]));
  out.unrelated_correct+=Number((await send(question(a,variant))).answer===a.value);
  out.unknown_correct+=Number((await send('What is '+b.person+'’s favourite book?')).answer==='Unknown');
  const disputed=await session.save();
  sizes.push(Buffer.byteLength(JSON.stringify(disputed)));
  await session.load(restored(disputed));
  for(const j of order){
    const c=claims[j];
    out.reopened+=Number(held(await send(question(c,variant)),c));
    await send(reply(c));
    out.resolved+=Number((await send(question(c,1-variant))).answer===c.truth);
  }
  await session.load(restored(await session.save()));
  const lateAnswers=[];
  for(const c of claims){
    out.reloaded+=Number((await send(question(c,variant))).answer===c.truth);
    const late=await send(c.replay);
    out.late_prompted+=Number(pending(late));
    const r=await send(question(c,1-variant));
    lateAnswers.push(r.answer);
    out.late_kept+=Number(r.answer===c.truth);
    // One last-arrival slot per person and topic gets the parsed human
    // corrections for free. Its final contents equal the last report.
    out.arrival_correct+=Number(c.late===c.truth);
  }
  for(const c of controls)out.unrelated_correct+=Number((await send(question(c,1-variant))).answer===c.value);
  const corrected=await session.save();
  const damaged=[];
  for(const loss of [50,100]){
    await session.load(restored(corrected));
    await session.damage(loss,mask,'scatter');
    await session.repair();
    for(const c of claims){
      const r=await send(question(c,variant));
      if(loss===50){
        damaged.push(r.answer);
        out.scatter_correct+=Number(r.answer===c.truth);
        out.scatter_unavailable+=Number(r.answer==='Unavailable');
      }else out.full_unavailable+=Number(r.answer==='Unavailable');
    }
  }
  const [one,two]=claims;
  const row={episode:i,topic:one.topic,layout,first_style:one.style,second_style:two.style,reverse,variant,
    first_person:one.person,second_person:two.person,second_topic:two.topic,
    first_truth:one.truth,second_truth:two.truth,first_arrival:one.late,second_arrival:two.late,
    first_final:lateAnswers[0],second_final:lateAnswers[1],mask,first_damaged:damaged[0],second_damaged:damaged[1],...out};
  trials.push(row);
}
// These regressions exercise the policy on plain user statements separately
// from the two-reporter measurements. They never enter the timing sample.
async function plainCorrections(){
  await session.reset();
  const say=text=>session.send(text);
  const ask='What does Enzo like?';
  await say('Enzo likes tea.');
  assert(!pending(await say('Enzo likes tea.')));
  const request=await say('Enzo likes coffee.');
  assert(prompt(request),'A bare contradiction should ask a question.');
  assert.deepEqual(request.choices.map(c=>c.word),['tea','coffee']);
  assert.equal((await say(ask)).answer,'Disputed');
  await say('the first one');
  assert.equal((await say(ask)).answer,'tea');
  await say('Enzo now likes plums.');
  assert.equal((await say(ask)).answer,'plums');
  await say('Actually, Enzo likes tea.');
  assert.equal((await say(ask)).answer,'tea');
  await say('Enzo lives in Malmö.');
  await say('Enzo moved to Lisbon.');
  await session.load(restored(await session.save()));
  assert.equal((await say('Where does Enzo live?')).answer,'Lisbon');
  assert.equal((await say(ask)).answer,'tea');
}
try{
  await plainCorrections();
  for(const episode of episodes){
    try{await run(episode)}
    catch(error){console.error('Episode failed',episode.i);throw error}
  }
}finally{await session.dispose()}
const summaries=[];
function group(topic='all',layout='all',first_style='all'){
  const row={topic,layout,first_style,...fresh()};
  for(const t of trials)if((topic==='all'||t.topic===topic)&&(layout==='all'||t.layout===layout)&&
    (first_style==='all'||first_style===t.first_style))for(const key of counters)row[key]+=t[key];
  summaries.push(row);
  return row;
}
const total=group();
for(const topic of topics)for(const layout of ['two_people','two_topics'])for(const style of replies){
  assert.equal(group(topic,layout,style).dialogs,8);
}
const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)];
console.log('Recall 4 clarification probe',total);
console.log(times.length,'messages, median',median(times).toFixed(3),'ms per message, mean',
  (times.reduce((a,b)=>a+b,0)/times.length).toFixed(3),'ms, median disputed JSON bytes',median(sizes));
assert.equal(total.dialogs,256);
assert.equal(total.disputes,512);
assert.equal(total.controls,768);
assert.equal(total.arrival_correct,256);
function csv(name,rows){
  const fields=Object.keys(rows[0]);
  const data=[fields.join(','),...rows.map(row=>fields.map(k=>{
    const value=String(row[k]);assert(!/[",\r\n]/.test(value));return value;
  }).join(','))].join('\n')+'\n';
  const file=new URL(name,import.meta.url);
  if(process.argv.includes('--write'))writeFileSync(file,data);
  else assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),data,name+' changed');
}
csv('clarifications.csv',summaries);
csv('clarification-trials.csv',trials);
