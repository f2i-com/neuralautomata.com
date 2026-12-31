// Written in isolation before viewing the current model, its training text or its output.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export const digest = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fields = ['name','friend','mentor','city','job','preference'];
const names = ['Nola','Dara','Jules','Suri','Emil','Farah','Quinn','Bryn'];
const mentor = [6,4,7,5,2,0,3,1];
const cities = ['Rotterdam','Oslo','Cusco','Salta','Bern','Limerick','Riga','Nagoya'];
const jobs = ['painter','baker','dancer','violinist','clerk','mason','pilot','poet'];
const likes = ['mangoes','bread','milk','tennis','tea','cocoa','figs','puzzles'];
const world = names.map((n,i)=>[n,names[(i+1)%8],names[mentor[i]],cities[i],jobs[i],likes[i]]);
const key = {f:'friend',m:'mentor',c:'city',j:'job',p:'preference'};

function stepsFor(rows, name, path) {
  const result = [];
  for (const field of path) {
    const row=rows.find(r=>r[0]===name);
    const value=row[fields.indexOf(field)];
    assert(value);
    result.push([name,field,value]);
    name=value;
  }
  return result;
}
function seed(rows) {
  return rows.flatMap(([n,f,m,c,j,p])=>[
    n+"'s friend is "+f+".",n+"'s mentor is "+m+".",n+" lives in "+c+".",
    n+" works as a "+j+".",n+" likes "+p+"."
  ]);
}
const questions = [];
// Every field has four prompts per depth. At depths 2–5 the two variants in
// a pair start at the same person but must reach different answers.
function ask(i,frame,path,pair=null) {
  const name=names[i];
  const steps=stepsFor(world,name,Array.from(path,ch=>key[ch]));
  questions.push({input:frame.replace('#',name),pair,steps,answer:steps.at(-1)[2]});
}
const direct={
  c:["Where does # live?","Do you know what city # lives in?", "Can you remind me where # is based?", "Which city is home to #?"],
  j:["What's #'s job?", "What does # do for work?", "Could you tell me what # does for a living?", "What is #'s line of work?"],
  p:["What does # like?", "What does # enjoy the most?", "Tell me what # likes best.", "Do you remember what # prefers?"],
  f:["Who is #'s friend?", "Can you name #'s friend?", "What is the name of #'s friend?", "Who's a friend of #?"],
  m:["Who's #'s mentor?", "What is #'s mentor called?", "Can you tell me the name of #'s mentor?", "Who is the person who mentors #?"]
};
let id=0;
for (const [k,frames] of Object.entries(direct)) for (const frame of frames) ask(id++%8,frame,k);
function paired(end, left, right, frame, style="s") {
  ++id;
  function span(path) {
    let t='#';
    for (const [i,k] of Array.from(path).entries()) {
      const of = style==='of' || (style==='mixed' && i===path.length-1);
      t=of ? 'the '+key[k]+' of '+t : t+"'s "+key[k];
    }
    return frame.replace('~',t);
  }
  // Avoid aliasing across the pair, and minimise cycles. No model used.
  let best=-1, start;
  for (let i=0;i<8;i++) {
    const index=(i+id)%8, n=names[index];
    const [a,b]=[left,right].map(path=>stepsFor(world,n,Array.from(path+end,ch=>key[ch])).map(s=>s[2]));
    if(a.at(-1)===b.at(-1))continue;
    const score= new Set([n,...a]).size+new Set([n,...b]).size;
    if (score>best) {best=score; start=index}
  }
  assert(Number.isInteger(start),[left,right,end].join('/'));
  for(const pre of [left,right])ask(start,span(pre),pre+end,id);
}
paired('c','f','m','Where does ~ live?');
paired('j','f','m','What is ~’s job?');
paired('p','m','f','What does ~ like?');
paired('f','m','f','Who is ~’s friend?');
paired('m','f','m','Who is ~’s mentor?');
paired('c','m','f','Please tell me where ~ lives.', 'of');
paired('j','m','f','What does ~ do for a living?', 'of');
paired('p','f','m','What does ~ like best?', 'of');
paired('f','f','m','Can you tell me who the friend of ~ is?', 'of');
paired('m','m','f','What is the name of the mentor of ~?');
paired('c','fm','mf','Which city does ~ live in?');
paired('j','mf','fm','What does ~ do?');
paired('p','fm','mf','What does ~ prefer?');
paired('f','mf','fm','Who is ~’s friend?');
paired('m','fm','mf','Who is ~’s mentor?');
paired('c','mf','fm','Can you tell me where ~ lives?', 'mixed');
paired('j','fm','mf','What job does ~ have?', 'of');
paired('p','mf','fm','Can you tell me what ~ likes?', 'of');
paired('f','fm','mf','Who is the friend of ~?', 'mixed');
paired('m','mf','fm','What is the name of the mentor of ~?', 'of');
paired('c','fmf','mff','Where does ~ live?');
paired('j','mmf','mfm','What is ~’s job?');
paired('p','ffm','fmf','What does ~ like?');
paired('f','mff','ffm','Who is ~’s friend?');
paired('m','fmm','mfm','Who is ~’s mentor?');
paired('c','mmf','fmm','What city is ~ based in?', 'mixed');
paired('j','ffm','mff','Can you tell me what ~ does for work?', 'mixed');
paired('p','mfm','fmm','What does ~ enjoy?', 'of');
paired('f','fmm','mmf','Can you name the friend of ~?', 'mixed');
paired('m','fmf','ffm','Who is the mentor of ~?', 'of');
paired('c','ffmm','fmfm','Where does ~ live?');
paired('j','fmfm','mffm','What does ~ do for work?');
paired('p','mfmm','mmfm','What does ~ like?');
paired('f','mffm','fmfm','Who is ~’s friend?');
paired('m','fmmf','fmfm','Who is ~’s mentor?');
paired('c','mfmf','fmmf','Do you know where ~ lives?', 'mixed');
paired('j','ffmf','fmff','What is the job of ~?', 'of');
paired('p','mmff','mfmf','What does ~ prefer?', 'mixed');
paired('f','mffm','mmff','Who is the friend of ~?', 'of');
paired('m','fmmf','mfmf','Tell me the name of the mentor of ~.', 'mixed');
for(let depth=1;depth<=5;depth++)for(const end of Object.values(key)){
  assert.equal(questions.filter(q=>q.steps.length===depth&&q.steps.at(-1)[1]===end).length,4);
}
assert.equal(new Set(questions.map(q=>q.input.replaceAll('’',"'"))).size,100);

const controls=[
  ['unknown field','When is Jules’s birthday?'],
  ['unknown field','What colour does Farah like best?'],
  ['unknown field','Where does Nola work?'],
  ['unknown field','Which city does Emil want to visit?'],
  ['unknown field','What is Suri’s mentor’s address at work?'],
  ['unknown field','What did Dara do for a living last year?'],
  ['unknown relation','Where does Quinn’s neighbour live?'],
  ['unknown relation','What does Bryn’s boss like?'],
  ['unknown relation','Who is the sister of Nola’s friend?'],
  ['unknown relation','What does the mentor of Jules’s brother do?'],
  ['yes/no','Is Suri a mentor?'],
  ['yes/no','Does Emil like his job?'],
  ['yes/no','Is Dara’s friend also Dara’s mentor?'],
  ['yes/no','Does Quinn live in the same city as Nola?'],
  ['ambiguous','Where does Emil or Bryn live?'],
  ['ambiguous','Who is the friend of Nola or Jules?'],
  ['ambiguous','What does Suri’s friend or mentor like?'],
  ['ambiguous','What is Dara’s friend’s or mentor’s job?'],
  ['over depth','Where does Farah’s mentor’s mentor’s friend’s friend’s mentor live?'],
  ['over depth','Who is Jules’s friend’s mentor’s friend’s mentor’s friend’s friend?']
].map(([control,input])=>({control,input}));

const conversations=[];
function newChat(theme){
  const turns=[];
  conversations.push({theme,turns});
  const turn=(input,task,kind,extra={})=>turns.push({input,task,kind,...extra});
  return {
    write:(q,name,field,value,task='new')=>turn(q,task,'stored',{fact:[name,key[field],value]}),
    read:(q,task,...steps)=>turn(q,task,'answer',{steps,answer:steps.at(-1)[2]}),
    absent:q=>turn(q,'missing','unknown'),
    conflict:(q,choices)=>turn(q,'dispute','conflict',{choices}),
    reset:()=>turn({reset:true},'clear','empty'),
    reload:()=>turn({reload:true},'reload','restored')
  };
}
const s=(n,k,v)=>[n,key[k],v];
const rec=[
 ['Ina','Sol','Joan','Len','Kobe','York','gardener','driver','pears'],
 ['Tess','Ray','Arlo','Val','Adelaide','London','singer','receptionist','potatoes'],
 ['Una','Max','June','Lin','Pune','Helsinki','chef','teacher','berries'],
 ['Erin','Rio','Zara','Gus','Hanoi','Cork','carpenter','dancer','peanuts']
];
for(const [a,b,c,d,u,v,j,k,p] of rec) {
  const {write,read,reload,absent,reset}=newChat('Composing updates · '+a);
  const first=a+'’s friend', second=first+'’s mentor', job='What is '+second+'’s job?';
  const f=s(a,'f',b),t=s(b,'m',c),z=s(c,'j',k);
  write(first+' is '+b+'.',a,'f',b);
  write(b+'’s mentor is '+c+'.',b,'m',c);
  write(c+' lives in '+u+'.',c,'c',u);
  absent(job);
  write(c+' works as a '+j+'.',c,'j',j);
  read(job,'composed',f,t,s(c,'j',j));
  write('Actually, '+c+' works as a '+k+'.',c,'j',k,'correction');
  read(job,'updated',f,t,z);
  write('Actually, '+c+' lives in '+v+'.',c,'c',v,'correction');
  reload();
  read('Where does '+second+' live?','after reload',f,t,s(c,'c',v));
  read(job,'after reload',f,t,z);
  write(d+' likes '+p+'.',d,'p',p);
  write('Actually, '+first+' is '+d+'.',a,'f',d,'correction');
  absent(job);
  read('What does '+first+' like?','rerouted',s(a,'f',d),s(d,'p',p));
  read('What is '+c+'’s job?','unrelated',z);
  reset();
  absent('Where does '+c+' live?');
}
for(const [a,b,c,d,u,v,j,k,p] of rec) {
  const {write,read}=newChat('Follow-ups · '+a);
  write(a+' lives in '+u+'.',a,'c',u);
  write(a+' works as a '+j+'.',a,'j',j);
  write(b+' lives in '+v+'.',b,'c',v);
  write(b+' works as a '+k+'.',b,'j',k);
  write(b+' likes '+p+'.',b,'p',p);
  write(a+'’s friend is '+b+'.',a,'f',b);
  read('Where does '+a+' live?','explicit',s(a,'c',u));
  read('What does she do for work?','pronoun subject',s(a,'j',j));
  read('What is '+b+'’s job?','explicit',s(b,'j',k));
  read('What does he like?','pronoun subject',s(b,'p',p));
  read('Who is '+a+'’s friend?','explicit',s(a,'f',b));
  read('Where do they live?','pronoun result',s(b,'c',v));
  read('Who is '+a+'’s friend?','explicit',s(a,'f',b));
  read('What is his job?','pronoun result',s(b,'j',k));
}
for (const [index,[a,b,c,d,u,v]] of rec.entries()){
  const {write,read,conflict,reload}=newChat('Disagreement · '+a);
  write(a+'’s friend is '+b+'.',a,'f',b);
  write(c+' says '+b+' lives in '+u+'.',b,'c',u,'report');
  const choices=[[u,c],[v,d]];
  const ask='Where does '+a+'’s friend live?';
  conflict(d+' says '+b+' lives in '+v+'.',choices);
  conflict(ask,choices);
  reload();
  conflict(ask,choices);
  const expected=[s(a,'f',b),s(b,'c',choices[index%2][0])];
  read({choose:index%2},'resolution',...expected);
  read(ask,'settled',...expected);
}
// Each of these is independent to avoid cascades from a rejected phrasing.
for(const [i,[n,f,m,d,c,v,j,k,p]] of rec.entries()){
  const variants={
    c:[n+' moved to '+c+'.',n+' is based in '+c+'.',n+' is living in '+c+'.','Remember that '+n+' lives in '+c+'.'],
    j:[n+' is a '+j+'.',n+'’s job is '+j+'.',n+' works as a '+j+'.',n+' is working as a '+j+'.'],
    p:[n+' likes '+p+'.',n+' prefers '+p+'.',n+' loves '+p+'.',n+' enjoys '+p+'.'],
    f:[n+'’s friend is '+f+'.',f+' is '+n+'’s friend.','Remember that '+n+'’s friend is '+f+'.',n+'’s friend is '+f+'.'],
    m:[m+' is '+n+'’s mentor.',n+'’s mentor is '+m+'.',n+'’s mentor is '+m+'.','Remember that '+m+' is '+n+'’s mentor.']
  };
  for(const [field,value] of Object.entries({c,j,p,f,m})){
    const {write}=newChat('Single fact · '+n+' · '+field);
    write(variants[field][i],n,field,value,'alternative statement');
  }
}

const legacy=JSON.parse(readFileSync(new URL('./development.json',import.meta.url),'utf8'));
const development=legacy.rows.map(([input,path,control])=>{
  const name=legacy.world.find(([person])=>input.includes(person))[0];
  // The old app supported just three reads. Keep the former depth-four
  // control outside the common set. Score it under each own scope only.
  if(control&&control!=='four lookups') return {input,control};
  const changed=control==='four lookups';
  const steps=stepsFor(legacy.world,name,changed?['friend','mentor','friend','city']:path);
  return {input,steps,answer:steps.at(-1)[2],changed};
});
export const protocol={
  fields,blind:{world,seed:seed(world),questions,controls},
  development:{world:legacy.world,seed:seed(legacy.world),questions:development},
  conversations
};
if(process.argv.includes('--protocol'))console.log('SHA-256',digest(protocol));
