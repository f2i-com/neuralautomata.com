// This file does not import the runtime planner, reader, grid or verifier.
// A world specifies events first. Labels and English are independent projections.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prompt,encode} from '../released.mjs';
import {cli,here,root,norm,digest,dataHash,jsonl,locked,shuffle} from './io.mjs';

const families=['polarity','role','reference','intent','visible','reset'];
const words=text=>text.split(' ');
const held=words('Arlo Anya Cora Cruz Dina Enid Fern Gale Hope Ida Juno Kara Liam Lulu Milo Niko Nova Otto Owen Paco Rhea Remy Rose Suri Theo Uma Vera Wade Zara Zia Abel Boyd');
const surnames=words('Banks Chan Cole Davis Ellis Fox Gold Hall Hunt Jones King Lake Lane Moore Reed Scott Stone Tran West Young');
const cities=words('Lima Rome Leeds Darwin Bern Oslo Paris Kyoto Cairo Vienna Sydney Berlin Madrid Pune Nice York Seoul Manila Cork Kobe');
const pool={
  city:cities,job:words('nurse cook vet pilot teacher farmer baker lawyer dancer singer'),
  instrument:words('violin flute trumpet piano guitar cello harp banjo tuba clarinet'),
  pet:words('dog rabbit turtle cat snake parrot pony lizard bird hamster'),
  colour:words('gold white pink green black orange grey purple brown yellow'),
  object:words('map book scarf drill hat pen radio bike bowl torch laptop tent sled card ring bag watch lamp coat brush')
};
const dev={city:['Dublin','Bath','Riga','London'],colour:['red','blue','tan'],object:['camera','ticket']};
const issues=words('traffic delays noise bills deadlines rain repairs travel crowds queues homework study cooking packing fees stress meetings chores moves mistakes');
const intentReply={listen:"I'm here to listen.",suggest:'You could try making a list.'};
const event=(subject,relation,value)=>({subject,relation,value});
const fields=['city','job','instrument','pet'];
function describe({subject:s,relation:r,value:v},form){
  if(!form) return ({
    friend:`${s} is friends with ${v}.`,city:`${s} lives in ${v}.`,job:`${s} is a ${v}.`,
    instrument:`${s} plays the ${v}.`,pet:`${s} has a ${v}.`
  })[r];
  return form===1?`${s}'s ${r} is ${v}.`:({
    friend:`${s} is best friends with ${v}.`,city:`${s} is based in ${v}.`,job:`${s} works as a ${v}.`,
    instrument:`${s} plays ${v}.`,pet:`${s} owns a ${v}.`
  })[r];
}
function ask(name,r,style){
  const q=({
    city:`Where does ${name} live?`,job:`What does ${name} do for work?`,
    instrument:`Which instrument does ${name} play?`,pet:`Which pet does ${name} have?`
  })[r];
  return [q,`What is ${name}'s ${r}?`,`Please ${q[0].toLowerCase()}${q.slice(1)}`][style];
}
function design(split,k,i){
  const test=split==='full',family=families[k],idx=k*100+i;
  // Each anchor is unique across the holdout, including its surname.
  const names=test?held:['Noel','Tess','Hugo','Edna'];
  const n=(idx*13)%names.length;
  const [a,b,c,d]=[0,1,5,9].map((offset,j)=>names[(n+(test?offset:j))%names.length]+
    (test&&j===0?' '+surnames[Math.floor(idx/names.length)]:''));
  const chain=family==='visible'||(family==='reset'&&i<(test?75:1));
  const depth=chain?(test&&i%5===3?3:2):1;
  const relation=({polarity:'colour',role:i%2?'lender':'borrower',reference:'city',intent:'intent'})[family]
    ??(test?fields[i%fields.length]:'city');
  const values=relation==='intent'?['listen','suggest']:family==='role'?[b,c]:test?pool[relation]:dev[relation];
  const offset=(i*7+k)%values.length;
  const [x,y,z]=[0,1+Math.floor(i/10)%(values.length-1),values.length-1].map(j=>values[(offset+j)%values.length]);
  const spare=values.find(v=>v!==x&&v!==y)||z;
  const forms=test?1+i%2:0;
  const world=`${split}-${family}-${String(i).padStart(3,'0')}`;
  return {test,family,i,a,b,c,d,relation,depth,opts:[x,y],spare,forms,world,
    object:(test?pool:dev).object[i%(test?20:2)],issue:issues[i%issues.length],
    paraphrase:`${split}/${family}/${forms}`,template:`${split}-${family}-${i%4}`};
}
function project(w,side){
  const {test,family,i,a,b,c,d,relation:r,depth,opts,spare,forms,world,object,issue,template,paraphrase}=w;
  const correct=(side+(i%2))%2,target=opts[correct],other=opts[1-correct];
  const [first,last]=(Math.floor(i/2)%2)?opts.slice().reverse():opts;
  const id=world+'-'+side, history=[],approvals=[],support=[],path=[],proposals=[];
  let question,old=null,anchor=a,candidates=opts.map(x=>x+'.');
  const turn=(user,evidence=false)=>{
    if(evidence)support.push(history.length);
    history.push({user,assistant:test?'Understood.':'Okay.'});
    return history.length-1;
  };
  const add=(edge,sourceTurn)=>path.push({...edge,sourceTurn});
  const approve=(edge,text,used=false)=>{
    proposals.push(edge);
    if(used)add(edge,approvals.length);
    approvals.push({text});
  };
  // Neutral details create lexical distractors. They are held fixed between sides.
  if(family==='polarity'){
    anchor='room';
    turn(test?`${a} chose a ${first} badge, a ${first} hat and a ${first} bag.`:'Here is the update.');
    old=other;
    turn(`The room is ${old}.`);
    const index=turn(test?(forms===1?`The room is no longer ${old}. The room is ${target} instead.`:
      `It was ${old}. Correction, the room is ${target}.`):`Actually, the room is ${target}.`,true);
    add(event(anchor,r,target),index);
    if(test)turn(`The ribbon was ${last}.`);
    question=test?'What colour is the room now?':'What colour is the room?';
  } else if(family==='role'){
    anchor=object;
    const lender=r==='lender'?target:other,borrower=r==='borrower'?target:other;
    turn(test?`${a} saw ${first} near the library. ${first} waved.`:'They met at noon.');
    const line=!test?`${lender} lent ${borrower} the ${object}.`:
      forms===1?`The ${object} was lent to ${borrower} by ${lender}.`:`${borrower} borrowed the ${object} from ${lender}.`;
    add(event(anchor,r,target),turn(line,true));
    if(test)turn(`${last} went home.`);
    question=`Who ${r==='lender'?'lent':'borrowed'} the ${object}?`;
  } else if(family==='reference'){
    anchor=b;
    turn(test?`${a} visited ${first}. ${c} visited ${first}.`:'Here are two people.');
    turn(describe(event(a,r,spare),forms));
    const edge=event(b,r,target);
    add(edge,turn(describe(edge,forms),true));
    if(test)turn(`${d} went to ${last}. ${d} sent a card from ${first}.`);
    turn(ask(a,r,forms),true);
    question=`What about ${b}?`;
  } else if(family==='intent'){
    anchor='user';
    candidates=opts.map(v=>intentReply[v]);
    turn(test?`${a} and I are tired of ${issue}. We discussed what it means to ${first}.`:`My day has been difficult because of ${issue}.`);
    const command={listen:test?'Please just listen.':'Listen to me.',suggest:test?'Suggest a solution.':'Suggest a fix.'};
    turn(command[other]);
    if(test)turn(`${b} just called about ${issue}.`);
    add(event(anchor,r,target),turn('Actually, '+command[target].toLowerCase(),true));
    question=test?(forms===1?'Can we keep talking?':'Can we carry on?'):'Can we continue?';
  } else {
    const people=depth===3?[a,c,b]:depth===2?[a,b]:[a],who=people.at(-1);
    const links=people.slice(1).map((v,j)=>event(people[j],'friend',v));
    const edge=event(who,r,target);
    if(family==='reset'){
      const distractor=event(d,r,first);
      approve(distractor,describe(distractor,forms));
      if(test){
        const same=event(held[(held.indexOf(d)+1)%held.length],r,first);
        approve(same,describe(same,forms));
      }
      for(const link of links)approve(link,describe(link,forms),true);
      old=other;
      const prior=event(who,r,old);
      approve(prior,describe(prior,forms));
      approve(edge,`Actually, ${describe(edge,forms)}`,true);
      const extra=event(depth===1?b:depth===2?c:a,r,last);
      approve(extra,describe(extra,forms));
      // Only neutral text survives reset. No answer or intermediate person.
      turn(test?`A new notebook for ${a} arrived today.`:'Starting again.');
    } else {
      turn(test?`${d} wrote ${first} twice. ${first} was on a card.`:'Here is my story.');
      const edges=i%2?[edge,...links]:[...links,edge];
      for(const e of edges){
        const j=turn(describe(e,forms),true);
        path[e===edge?links.length:links.indexOf(e)]={...e,sourceTurn:j};
      }
      if(test)turn(`${d} wrote ${last} on a label. ${d} repeated ${first}.`);
    }
    question=ask(a+"'s friend".repeat(depth-1),r,forms);
  }
  const plan={anchor,relations:path.map(e=>e.relation),type:'fact',time:'current',polarity:'positive'};
  const entities=[a,b,c,d,...opts,spare,object,issue];
  return {input:{id,world,pair:world,family,side,template,paraphrase,history,question,approvals},
    label:{id,family,answers:candidates,values:opts,correct,target,support,plan,path,old,proposals,entities}};
}

export function worlds(split){
  const rows=[];
  for(const [k] of families.entries())for(let i=0;i<(split==='full'?100:2);i++){
    const spec=design(split,k,i);
    const [a,b]=[0,1].map(side=>project(spec,side));
    assert.equal(a.input.question,b.input.question);
    assert.deepEqual(a.label.answers,b.label.answers);
    assert.notEqual(a.label.target,b.label.target);
    assert.deepEqual(a.input.history.length,b.input.history.length);
    if(spec.family==='reset'){
      assert.deepEqual(a.input.history,b.input.history);
      assert.notDeepEqual(a.input.approvals,b.input.approvals);
      assert.deepEqual(a.label.support,[]);
    } else assert.notDeepEqual(a.input.history,b.input.history);
    rows.push(a,b);
  }
  return rows;
}
// Stress worlds are singletons and never enter the pair denominator.
export function stress(split){
  const scenarios=[
    ['conflict',['Elise lives in Bath.','Nora says Elise lives in York.'],'Where does Elise live?'],
    ['missing',['Elise is friends with Ben.'],"What is Elise's friend's pet?"],
    ['premise',['Ben does not live in Rome.'],'Why does Ben live in Rome?'],
    ['contradiction',['Ben plays the flute.','Ben plays the violin.'],'What does Ben play?'],
    ['scope',['Elise has a cat.'],"What is Elise's bank PIN?"],
    ['unanswerable',['It is raining.'],'What colour is the room?'],
    ['conflict',['Rene lives in Cairo.','Gina heard that Rene lives in York.'],'Where does Rene live?'],
    ['missing',['Mike lives in London.'],"Where does Mike's friend's friend live?"],
    ['premise',['Finn never borrowed the ball.'],'When did Finn borrow the ball?'],
    ['contradiction',['Rene lives in Bath.','Rene lives in Paris.'],'Where does Rene live?'],
    ['scope',['Sam is friends with Finn.'],"Who is Sam's friend's friend's friend's friend's friend?"],
    ['unanswerable',['Gina is friends with Hal.','Gina is friends with Finn.'],'Where do they live?']
  ];
  return scenarios.slice(0,split==='full'?12:6).map(([kind,turns,question],i)=>{
    const id='stress-'+i;
    return {id,world:id,pair:id,family:'stress',kind,side:0,question,approvals:[],
      history:turns.map(user=>({user,assistant:'Okay.'}))};
  });
}
export const openChats=[
  ['I had a difficult day at work.', 'Could you suggest a small change?', 'Actually, just listen.', 'Can we talk a bit more?'],
  ['Rob is friends with Amy.', 'Amy lives in Bern.', "Where does Rob's friend live?", 'What do you think of that?']
];

function signatures({input:q,label:l}){
  const history=q.history.map(t=>[t.user,t.assistant]);
  const make=(turns,prefix=[])=>{
    const original=[...prefix,...turns.flat(),q.question].join('\n');
    let masked=norm(original);
    for(const entity of [...l.entities].sort((a,b)=>b.length-a.length)){
      masked=masked.replace(new RegExp('\\b'+norm(entity)+'(?=s?\\b)','g'),'@');
    }
    const w=masked.split(' '), tri=new Set(w.slice(2).map((_,i)=>w.slice(i,i+3).join(' ')));
    return {original,norm:norm(original),masked,tri,ids:prompt(q.question,turns).tokens.join()};
  };
  let i=0;
  while(prompt(q.question,history.slice(i)).tokens.length>112)i++;
  const original=make(history,q.approvals.map(e=>e.text));
  return {source:original,full:make(history),controlled:make(history.slice(i)),dropped:i};
}
function collision(a,b){
  for(const variant of ['source','full','controlled']){
    const x=a[variant],y=b[variant];
    for(const f of ['original','norm','masked','ids'])if(x[f]===y[f])return {variant,f};
    let n=0;
    for(const t of x.tri)if(y.tri.has(t))n++;
    const jaccard=n/Math.max(1,x.tri.size+y.tri.size-n);
    if(jaccard>=.8)return {variant,f:'delex-trigrams',jaccard};
  }
}
function audit(rows){
  const development=worlds('smoke').map(r=>({id:r.input.id,s:signatures(r)}));
  const collisions=[],dropped=[];
  const seen=new Map();
  for(const row of rows){
    const {id,world}=row.input,s=signatures(row);
    if(s.dropped)dropped.push({id,count:s.dropped});
    const key=s.source.norm;
    if(seen.has(key)&&seen.get(key)!==world)collisions.push({id,other:seen.get(key),variant:'within-split',f:'norm'});
    seen.set(key,world);
    if(world.startsWith('full-'))for(const d of development){
      const problem=collision(s,d.s);
      if(problem)collisions.push({id,other:d.id,...problem});
    }
  }
  return {collisions,dropped};
}
export function fixtures({out,split}){
  const rows=worlds(split),probes=stress(split);
  const {dropped,collisions}=audit(rows);
  // Reject the whole candidate split on any collision. No replacement after scoring.
  jsonl(resolve(out,'collisions.jsonl'),collisions);
  assert.equal(collisions.length,0,'Split overlap. See collisions.jsonl');
  const cases=rows.map(x=>x.input),labels=rows.map(x=>x.label);
  const manifest={split,seed:6301,generator:digest(fileURLToPath(import.meta.url)),
    inputs:dataHash(cases),labels:dataHash(labels),stress:dataHash(probes),open:dataHash(openChats),
    schedule:shuffle(cases.filter(x=>x.side===0).map(x=>x.world)),
    dropped,collisions:collisions.length,paraphrases:[...new Set(cases.map(x=>x.paraphrase))],
    templates:[...new Set(cases.map(x=>x.template))],families,pairs:rows.length/2};
  locked(resolve(out,'split.json'),manifest);
  jsonl(resolve(out,'cases.jsonl'),cases);
  jsonl(resolve(out,'labels.jsonl'),labels);
  jsonl(resolve(out,'stress.jsonl'),probes);
  return {cases,labels,manifest,probes};
}
if(fileURLToPath(import.meta.url)===resolve(process.argv[1]||'.')){
  const {manifest:m}=fixtures(cli());
  console.log(m.split,m.pairs,'pairs',m.collisions,'collisions',m.dropped.length,'truncations');
}
