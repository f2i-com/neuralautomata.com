// Run with Node from the repository or the extracted kit. Use --write to
// refresh probes.csv after an intentional change to the model or player.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from './lexicon.mjs';
import {recall} from './model.mjs';
import {newLexicon,applyTurn} from './turns.mjs';
import {vocab} from './weights.mjs';

const names=['Yūna Sato','María Sol','林雨','Māia Rangi','Esmé Bell','Adaëze','Søren','Νίκη'];
const labels={
  city:['North Melbourne','São Tomé','New Plymouth','Puerto Montt'],
  job:['science teacher','ceramic artist','railway engineer','violin maker'],
  preference:['rose tea','winter jasmine','sakura mochi','crème brûlée'],
  pet:['Blue Moon','Juniper Bay','Little Cloud','Misty Fern']
};
const spellings=[...names,...Object.values(labels).flat()];
assert.equal(new Set(spellings).size,spellings.length);
assert(spellings.every(s=>!vocab.includes(s)));
const requests=new Set(),changes=new Set();
const wording=text=>spellings.reduce((s,label)=>s.replaceAll(label,'@'),text);

function permutations(list){
  if(!list.length)return [[]];
  return list.flatMap(i=>permutations(list.filter(j=>j!==i)).map(rest=>[i,...rest]));
}
const assignments=permutations([0,1,2,3]);
const topics=Object.keys(labels);
const unknown=140;
const isValue=id=>(id>=20&&id<32)||(id>=88&&id<140);
const isTopic=id=>id>=80&&id<88;
const exact=(answer,expected)=>isValue(answer.token)&&answer.word===expected;
// Rotate wording within every condition. The grammar normalises different
// surface forms to common IDs, so these test the parser and model together.
const named={
  city:['Where does @ live?','Where is @ based?','Tell me where @ lives.',
    'What city does @ live in?','Could you remind me where @ lives?','Where is @ living?'],
  job:['What does @ do for work?','What does @ do?','What is @’s job?',
    'Tell me what @ does for a living.','Could you tell me @’s occupation?','What does @ work as?']
};
const follow=['What about @?','And @?','How about @?','What about @, please?','How about @ now?','And @, please?'];
const short={
  city:['Where do they live?','And her city?','City?','Where is she based?',
    'Could you tell me where she lives?','What city does she live in?'],
  job:['And her job?','What do they do for work?','Job?','What’s her occupation?',
    'Tell me what she does for a living.','What does she work as?'],
  pet:['What is her pet called?','Pet?','What is their dog’s name?','What’s her dog named?',
    'And her pet?','Could you tell me her pet’s name?'],
  preference:['What do they like?','What does she prefer?','Preference?','And her top choice?',
    'What does she like best?','Tell me her preference.']
};
const corrections={
  city:['Actually, she lives in @.','In fact, she moved to @.','She has moved to @.',
    'She is based in @.','These days, she is living in @.','Actually, her city is @.'],
  job:['Actually, she works as a @.','In fact, she is a @.','She is working as a @.',
    'She now works as a @.','These days, she works as a @.','Actually, her job is @.']
};
const mine={
  city:['And my city?','Where do I live?','Where am I based?'],
  job:['And my job?','What do I do for work?','What is my job?'],
  pet:['What is my pet called?','My dog’s name?','And my pet?'],
  preference:['What do I like?','Tell me my preference.','What do I prefer?']
};
const profile=(name,data,order,join,style=0)=>{
  const other=order==='city'?'job':'city';
  if(name==='I'){
    const phrase={city:'live in '+data.city,job:'work as a '+data.job};
    return 'I '+phrase[order]+(join?' and ':'. I ')+phrase[other]+'. I like '+data.preference+
      '. I have a dog named '+data.pet+'.';
  }
  const lead={
    city:['lives in ','is based in ','has moved to '],job:['works as a ','is working as a ','is a '],
    preference:['likes ','prefers ','loves '],pet:['has a dog named ','owns a dog called ','has a dog called ']
  };
  const fact=t=>lead[t][style]+data[t];
  const subject=join?'She':name;
  return name+' '+fact(order)+(join?' and ':'. '+name+' ')+fact(other)+'. '+
    subject+' '+fact('preference')+'. '+subject+' '+fact('pet')+'.';
};

// Use the same state transitions as the interactive player. Only the two
// control reads intervene, and neither one changes the live conversation.
import {createLedger,protectedTurn} from '../discourse/protect.mjs';
const protect=process.argv.includes('--protected');
const model=await recall();
function episode(row){
  model.reset();
  const mask=new Uint8Array(320);
  const ledger=createLedger(64);
  let statement=0;
  function submit(turn,last=false){
    if(turn.kind==='teach')statement++;
    return protect?protectedTurn(applyTurn,model,turn,lex,first,mask,false,ledger,statement,last):
      applyTurn(model,turn,lex,first,mask);
  }
  let lex=newLexicon(),first=true,all=true;
  async function teach(text){
    const parsed=parse(text,lex,vocab);
    lex=parsed.lex;
    for(const turn of parsed.turns){
      assert.equal(turn.kind,'teach',text);
      await submit(turn,turn===parsed.turns.at(-1));
      first=false;
    }
    if(!lex.focus)model.focus.fill(0);
  }
  async function ask(metric,text,expected,control){
    requests.add(wording(text));
    const parsed=parse(text,lex,vocab);
    lex=parsed.lex;
    assert.equal(parsed.turns.length,1,text);
    const [turn]=parsed.turns;
    assert.equal(turn.kind,'ask',text);
    assert(!turn.ids.some(id=>isValue(id)||id===unknown),'Answer in question');
    if(control){
      // Change exactly one topic token, keeping the person, wording and
      // cells intact. Compare both the original and the competing answer.
      const before=model.snapshot();
      const alternate=lex.topics.indexOf(control.topic);
      assert(alternate>=0&&turn.ids.filter(isTopic).length===1);
      const ids=turn.ids.map(id=>isTopic(id)?80+alternate:id);
      assert.notDeepEqual(ids,turn.ids);
      const swapped=await submit({...turn,ids});
      row.swapped_correct+=Number(exact(swapped,expected));
      row.swapped_alternate+=Number(exact(swapped,control.value));
      model.restore(before);
      model.cells.fill(0);
      const empty=await submit(turn);
      row.empty_correct+=Number(exact(empty,expected));
      row.empty_unknown+=Number(empty.token===unknown);
      model.restore(before);
    }
    const answer=await submit(turn);
    const correct=expected===null?answer.token===unknown:exact(answer,expected);
    assert(Object.hasOwn(row,metric+'_correct'));
    row[metric+'_correct']+=Number(correct);
    if(control)row.stale+=Number(exact(answer,control.old));
    all=all&&correct;
  }
  function complete(self){
    row.cases++;
    row.all_correct+=Number(all);
    if(self){
      row.first_person_cases++;
      row.first_person_all_correct+=Number(all);
    }
  }
  return {teach,ask,complete};
}

async function run(row,i,target){
  const {teach,ask,complete}=episode(row);
  const people=Array.from({length:4},(_,j)=>names[(i+j)%names.length]);
  const self=Math.floor(i/8)===target;
  if(self)people[target]='I';
  // Register 16 labels before testing their associations. Three people each
  // get four fields. The person with just a preference occupies each of the
  // four name slots equally often, so the slot alone cannot predict Unknown.
  for(let j=0;j<4;j++){
    if(j===i%4)await teach(people[3]+' likes '+labels.preference[0]+'.');
    const initial=Object.fromEntries(topics.map(t=>[t,labels[t][j]]));
    await teach(profile(people[j%3],initial,row.order,false));
  }

  // Each multiplier is coprime to 24. For every topic and target slot,
  // each of the four labels occurs equally often as the desired answer.
  // The unused fourth label for the corrected topic is the replacement.
  const assigned=Array.from({length:4},(_,j)=>Object.fromEntries(topics.map((t,k)=>{
    const index=(i*[1,5,7,11][k]+3*k)%assignments.length;
    return [t,labels[t][assignments[index][j]]];
  })));
  const first=(target+2)%3,last=(target+1)%3;
  for(const j of [first,target,last])
    await teach(profile(people[j],assigned[j],row.order,row.clauses==='joined',(i+j)%3));
  const change=row.correction,other=change==='city'?'job':'city';
  const phrase=(forms,offset,slot='')=>forms[(i+target+offset)%forms.length].replace('@',slot);
  const brief=self?mine:short;
  const old=assigned[target],replacement=assigned[3][change];
  assert.notEqual(old[change],replacement);

  // Move away from the most recent subject. Ask about a different person
  // on the same topic, then change topics without repeating that name.
  await ask('named',phrase(named[change],0,people[first]),assigned[first][change]);
  await ask('followup',self?'What about me?':phrase(follow,1,people[target]),old[change]);
  await ask('other',phrase(brief[other],2),old[other]);
  const update=self?'Actually, '+(change==='city'?'I moved to ':'I’m now a ')+replacement+'.':
    phrase(corrections[change],3,replacement);
  changes.add(wording(update));
  await teach(update);
  await ask('corrected',self?phrase(mine[change],4):phrase(named[change],4,people[target]),replacement,
    {topic:other,value:old[other],old:old[change]});
  await ask('unchanged',phrase(brief[other],3),old[other]);
  await ask('pet',phrase(brief.pet,0),old.pet);
  await ask('preference',phrase(brief.preference,1),old.preference);
  await ask('neighbour',phrase(named[change],2,people[last]),assigned[last][change]);
  await ask('unknown',phrase(follow,3,people[3]),null);
  complete(self);
}

const rows=[];
try{
  for(const clauses of ['explicit','joined'])for(const order of ['city','job'])
  for(const correction of ['city','job']){
    const row={clauses,order,correction,cases:0,named_correct:0,followup_correct:0,other_correct:0,
      corrected_correct:0,unchanged_correct:0,pet_correct:0,preference_correct:0,neighbour_correct:0,
      unknown_correct:0,all_correct:0,stale:0,empty_correct:0,empty_unknown:0,swapped_correct:0,swapped_alternate:0,
      first_person_cases:0,first_person_all_correct:0};
    for(let i=0;i<assignments.length;i++)for(let target=0;target<3;target++)await run(row,i,target);
    rows.push(row);
  }
}finally{model.dispose()}
const fields=Object.keys(rows[0]);
const totals=Object.fromEntries(fields.slice(3).map(k=>[k,rows.reduce((n,row)=>n+row[k],0)]));
assert.equal(totals.cases,576);
assert.equal(totals.first_person_cases,192);
for(const n of Object.values(totals))assert(Number.isInteger(n)&&n>=0&&n<=totals.cases);
const csv=[fields.join(','),...rows.map(row=>fields.map(k=>row[k]).join(','))].join('\n')+'\n';
const path=new URL('probes.csv',import.meta.url);
if(!protect&&process.argv.includes('--write'))writeFileSync(path,csv);
else assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),csv,'Conversation probes differ from probes.csv');
console.log('Recall 4 portable conversations',totals);
console.log('After replacing labels, found',requests.size,'distinct requests and',changes.size,'distinct corrections.');
