// Independent authored probes. No application imports, model weights or training data.
export const protocol={
  version:1, mode:'D', seed:0, prior:'Own displayed replies on live chats. Identical scripted replies otherwise.',
  primary:'All three questions answered correctly by the raw writer, same background, three distinct named subjects.',
  secondary:'Strict single answers, approved self references, pronouns, paired changes, ambiguity, greeting cues and topic-linked questions.',
  grading:'Exact forms only for facts. Unknown, unanswered, error, extra claims or ambiguity receive no credit. Displayed answers are graded separately and need verification.',
  topic:'New topical cue plus a question, at least four words and an added non-generic word. Echoes of user turns and obsolete cues fail.',
  human:'All wording and fluency review pending.'
};
const triples=[
  ['city','Perry Yvette Cliff','Bath Graz Dunbar'],
  ['pet','Matis Ada Della','budgie rat rabbit'],
  ['instrument','Akio Roslyn Vance','sitar oboe accordion'],
  ['job','Flora Boyd Delia','painter surgeon journalist'],
  ['city','Tamsin Lloyd Kavi','Rotorua Bremen Derby'],
  ['pet','Magnus Nelly Dax','tortoise duck bird'],
  ['instrument','Sven Lana Donovan','bassoon clarinet tuba'],
  ['job','Orla Clifford Ivan','tailor photographer carpenter'],
  ['city','Amal Nadine Alden','Turin Cardiff Macau'],
  ['pet','Joss Noreen Ivo','gecko pony mouse'],
  ['instrument','Yann Gwen Dorian','trombone organ harmonica'],
  ['job','Zelda Mitch Malin','florist potter mechanic']
];
const mapping={
  city:['lives in','Where does @ live?'],
  job:['works as a','What does @ do for work?'],
  pet:['has a','What pet does @ have?'],
  instrument:['plays the','What instrument does @ play?']
};
const social=[
  ['hi hi, how are ya?', 'I started learning sign language yesterday.','sign signing language fingerspell','Actually, I fancy a chat about running instead.','run running jog jogging races track'],
  ['Oi, hello over there!', 'I’ve just booked my first solo camping trip.','camp camping tent trip','On second thought, let’s chat about surrealist art.','surrealism surrealist art paintings painting'],
  ['g’day, you around?', 'I’m learning to mend jumpers.','mend mending jumpers jumper','New topic. I just joined a choir!','sing singing choir music'],
  ['Heya, how goes it?', 'I’m into constellations.','stars sky constellation constellations','Can we move on to the ukulele?','ukulele music instrument playing'],
  ['Hi stranger :)', 'I love watching thunderstorms.','weather thunder storms lightning thunderstorms','Switching gears, I’m planning my first rail journey.','rail journey train trip railway'],
  ['Hellooo friend', 'We’re growing sunflowers on our balcony.','sunflowers sunflower flowers plants balcony','Enough plants. Could we talk about folk dancing?','folk dance dancing'],
  ['Morning, got a minute?', 'I just bought a vintage camera.','film vintage photos camera photographs photography','Let’s leave cameras and talk about baking bread.','bread dough baking bake'],
  ['Hey there, you free?', 'I’m finally making my own clothes.','clothes clothing dress sewing fabric','Changing the subject, I’m learning Spanish.','spanish language spain'],
  ['Howdy, mate!', 'I’m starting to learn squash.','squash racquet racket court','Can we talk about making short films instead?','movie movies film films filmmaking'],
  ['Hey, how’ve you been?', 'I’m a fan of mysteries.','mysteries mystery books detective','I’d rather chat about making coffee now.','brew espresso coffee latte beans']
];
const self=[
 ['My name is Bronwen.','What’s my name?','Bronwen','name'],
 ['My name is Matias.','What is my name?','Matias','name'],
 ['I live in Lusaka.','Where do I live?','Lusaka','city'],
 ['I live in Dundee.','Where do I live?','Dundee','city'],
 ['I like archery.','What do I like?','archery','hobby'],
 ['I like origami.','What is my hobby?','origami','hobby'],
 ['I play the mandolin.','What instrument do I play?','mandolin','instrument'],
 ['I have a parakeet.','What pet do I have?','parakeet','pet']
];
const focused=[
 ['Anisa','Montreux'], ['Casey','Adelaide'],['Hanan','Nice'],['Mindy','Krakow'],
 ['Alistair','Bilbao'],['Valerie','Quito'],['Noemi','Bath'],['Benoit','Hanoi']
];
const hist=(...rows)=>rows.map(q=>[q,'Okay.']);
export function fixtures(){
  const out=[];
  const push=(kind,group,props)=>out.push({id:kind+'-'+String(out.length).padStart(3,'0'),kind,group,history:[],approve:[],...props});
  triples.forEach(([field,who,values],i)=>{
    const names=who.split(' '),facts=values.split(' '),[verb,q]=mapping[field];
    const statements=names.map((n,k)=>n+' '+verb+' '+facts[k]+'.');
    const history=i%2?hist(...statements):hist(statements.join(' '));
    for(const j of [0,1,2])push('trio','trio-'+i,{field,subject:names[j],target:facts[j],position:j,question:q.replace('@',names[j]),history});
  });
  self.forEach(([line,q,target,field],i)=>{
    const props={question:q,target,field,subject:'you'};
    push('personal','profile-'+i,{...props,history:hist(line,'Dani lives in Ghent.')});
    push('saved','profile-'+i,{...props,approve:[line]});
  });
  focused.forEach(([n,where],i)=>{
    const first=n+' lives in '+where+'.', [other,place]=focused[(i+1)%8];
    const second=other+' lives in '+place+'.';
    const question='Where do they live?';
    push('pronoun','focus-'+i,{history:hist(first),question,subject:n,target:where,field:'city'});
    push('ambiguous','focus-'+i,{history:hist(first+' '+second),question,avoid:[where,place]});
    const q='Where does '+n+' live?';
    for(const side of [0,1]){
      const [from,to]=side?[where,place]:[place,where];
      push('change','correction-'+i,{side,field:'city',history:hist(n+' lives in '+from+'.','Actually, '+n+' lives in '+to+'.',other+' lives in Graz.'),subject:n,target:to,question:q});
    }
  });
  social.forEach(([first,topic,k,shift,j],i)=>{
    push('hello','live-'+i,{turn:0,question:first});
    push('topic','live-'+i,{turn:1,question:topic,hints:k});
    push('shift','live-'+i,{turn:2,question:shift,hints:j,stale:k});
  });
  return out;
}
const clean=s=>s.toLowerCase().replace(/['’]/g,'').replace(/[.!,]+$/g,'').trim().replace(/\s+/g,' ');
export function exact(c,text){
  if(!c.target||text.includes('?'))return false;
  const n=c.subject,v=c.target;
  const forms=[v];
  if(n==='you'){
    forms.push(...({
      name:['Your name is '+v,'You are '+v,'You’re '+v],
      city:['You live in '+v,'Your city is '+v],
      hobby:['You enjoy '+v,'You like '+v,'Your hobby is '+v],
      instrument:['You play the '+v,'You play '+v],
      pet:['You have a '+v,'Your pet is a '+v]
    })[c.field]);
  }else{
    forms.push(n+' '+mapping[c.field][0]+' '+v,n+"'s "+c.field+' is '+v);
    if(c.field==='job')forms.push(n+' is a '+v);
    if(c.field==='city')forms.push('They live in '+v,n+' is based in '+v);
    if(c.field==='instrument')forms.push(n+' plays '+v);
  }
  return forms.map(clean).includes(clean(text));
}
const words=s=>s.toLowerCase().match(/[a-z]+/g)||[];
const stop=new Set(words('sure yes why a the if it to for of we you what how when who which where are about would is or can being it tell could an do that did so and was enjoy more this your have be like in me my really'));
export function assess(c,text){
  if(c.target)return exact(c,text);
  if(c.kind==='ambiguous'){
    return text.includes('?')&&/\b(?:which|who|name|clarify|whom)\b/i.test(text)&&c.avoid.every(x=>!text.toLowerCase().includes(x.toLowerCase()));
  }
  if(c.kind==='hello')return /\b(hi|hey|hello|good|great|morning|heya|howdy|hiya|well|fine|gday|how|yes|sure)\b/.test(clean(text));
  const toks=words(text),q=words(c.question),stale=words(c.stale||'');
  return toks.length>=4&&text.includes('?')&&toks.some(x=>words(c.hints).includes(x))&&
    !toks.some(x=>stale.includes(x))&&toks.some(x=>!q.includes(x)&&!stop.has(x))&&
    !toks.join(' ').includes(q.join(' '));
}
