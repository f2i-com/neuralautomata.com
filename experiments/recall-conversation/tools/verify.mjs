import assert from 'node:assert/strict';
import {createReasoner} from '../reasoner.mjs';
import {plan} from '../model/planner.mjs';
const api=await createReasoner();
let checks=0;
async function send(text,expect,kind,operation){
  const r=await api.send(text);
  assert.deepEqual([r.kind,r.answer],[kind,expect],text+' '+JSON.stringify(r));
  if(operation)assert.equal(r.operation,operation,text);
  checks++;
  return r;
}
const teach=t=>send(t,'Remembered','stored','write');
const ask=(q,a)=>send(q,a,'answer','read');
const edit=t=>send(t,'Confirmed','stored','correct');
const saved=()=>JSON.parse(JSON.stringify(api.save()));
const readOnly=async text=>{
  const before=saved();
  const r=await api.send(text);
  assert.ok(['error','unknown'].includes(r.kind),text+' '+JSON.stringify(r));
  assert.deepEqual(saved(),before,text+' changed saved memory');
  checks++;
};
try{
  for(const fact of ['Mira’s friend is Leo.','Zoe says Leo lives in Perth.','Leo’s mentor is Nia.',
      'Nia’s friend is Finn.','Finn’s mentor is Eva.','Eva works as a pilot.','Leo works as a chef.','Nia likes tea.'])
    await teach(fact);
  const q='What is Mira’s friend’s mentor’s friend’s mentor’s job?';
  const r=await ask(q,'pilot');
  assert.deepEqual(r.steps.map(s=>s.value),['Leo','Nia','Finn','Eva','pilot']);
  await edit('Actually, Eva works as a baker.');
  await ask(q,'baker');
  await ask('Who is Mira’s friend?','Leo');
  await ask('What do they do?','chef');
  await ask('Where do they live?','Perth');
  await ask('Tell me where they live.','Perth');
  await ask('Where are they based?','Perth');
  await ask('What does he do?','chef');
  await ask('And Eva?','baker');
  await ask('What about Leo?','chef');
  await ask('Where does Mira’s friend live?','Perth');
  const conflict=await send('Sam says Leo lives in Hobart.','Needs a check','conflict','write');
  assert.deepEqual(conflict.choices.map(c=>c.source),['Zoe','Sam']);
  const fixed=await api.choose(1);
  assert.equal(fixed.answer,'Hobart');
  assert.equal(fixed.steps.length,2);
  await ask('Where does Mira’s friend live?','Hobart');
  await send('Zoe says Leo lives in Canberra.','Kept earlier answer','stored');
  await ask('Where do they live?','Hobart');
  const before=saved();
  await api.facts();await api.facts();
  assert.deepEqual(saved(),before);
  api.reset();api.load(before);
  await readOnly('What do they like?');
  await ask(q,'baker');
  for(const t of ['Possibly Mira lives in Bonn.', 'Apparently Mira lives in Bonn.', 'Probably Mira likes coffee.',
    'Who is their friend and who is their mentor?', 'Leo likes coffee and works as a chef.',
    'Leo is not a doctor.', 'Where does Leo live or work?', 'Leo lives in Sydney?',
    'What was Leo’s old job?', 'Does Leo live in Perth?', 'Which food does Nia like?', 'Who is $?',
    'Mira lives in Perth. Eva likes tea.', '^ says $ lives in %', 'What is <stop>?',
    'Who is Mira’s friend’s mentor’s friend’s mentor’s friend’s mentor?', 'a'.repeat(481)])
    await readOnly(t);
  await teach('Please remember that Rose lives in New York.');
  await ask('Where does Rose live?','New York');
  await edit('Actually, they live in Lima.');
  await ask('Where does Rose live?','Lima');
  api.reset();
  await teach('Mira lives in Perth.');
  await teach('Leo lives in Rome.');
  await readOnly('What is Mira’s birthday?');
  await readOnly('Actually, she lives in Hobart.');
  await ask('Where does Leo live?','Rome');
  await teach('Mira works as a baker.');
  await readOnly('Actually, Mira is a friend of Leo.');
  await readOnly('Leo is a mentor of Mira.');
  await ask('What is Mira’s job?','baker');
  await readOnly('Who is Mira or Leo?');
  await readOnly('Actually, she lives in Paris.');
  await ask('Where does Mira live?','Perth');
  assert.equal(plan('actually $ works as a %').operation,'correct');
  assert.equal(plan('^ says $ lives in %').operation,'write');
  assert.equal(plan('what does $ do').operation,'read');
  assert.equal(plan('does $ live in %').operation,'reject');
  assert.throws(()=>plan('outside vocab'));
  console.log('Verified',checks,'text interactions, read-only inspection, reload, choice replay and all four model actions.');
}finally{api.dispose()}
