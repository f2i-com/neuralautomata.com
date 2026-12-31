// The grammar extracts names and relation spans. The learned encoder ranks
// fields currently present for that person. Values never enter the encoder.
import {createGrid} from './memory/grid.mjs';
import {prepare} from './association/rank.mjs';
import {plan} from './model/planner.mjs';

export const stories=[
 ['Mira','mentor','Leo'],['Leo','instrument','cello'],['Leo','hobby','rowing'],
 ['Mira','city','Perth'],['Leo','friend','Nia'],['Nia','instrument','piano'],
 ['Nia','city','Kyoto'],['Mira','hobby','drawing'],['Mira','friend','Finn'],
 ['Finn','hobby','photography'],['Finn','mentor','Eva'],['Eva','job','baker']
];
export const firstQuestion='What does Mira’s tutor play?';
const clean=s=>s.normalize('NFC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ');
const fold=s=>clean(s).toLowerCase();
const equal=(a,b)=>fold(a)===fold(b);
const literal=s=>s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
// Only unambiguous relationship answers change pronoun focus. An arbitrary
// value can have the same spelling as another person in the directory.
const personLink=r=>/^(?:mentor|tutor|friend|pal|coach|trainer|teacher|sibling|parent|brother|sister|colleague|neighbour|neighbor|partner|manager|adviser|advisor)$/i.test(r);
const refuse=(note,steps=[])=>({kind:'reject',answer:'Try rephrasing',note,steps});
const guide='Try “Mira’s instrument is flute.” or “What does Mira play?”';
const unsure=/\b(?:maybe|suppose|perhaps|possibly|probably|apparently|allegedly|if|not|never|or|and|might|guess|used to|no longer|unless|yesterday|tomorrow)\b/i;
const label=/^[\p{L}\d][\p{L}\p{M}\d' -]*$/u;
function validate(person,field,value){
  if(!label.test(person)||person.length>40||!label.test(field)||field.length>48||!value||value.length>80||
      /[?!.;<>]|'s\b/.test(field)||/'s\b/.test(person)||/[?!.;<>]/.test(value)||
      /^(?:she|he|they|her|his|their|this|the|my|your|what|where|when|could|how|do|does|is|are|who|can|why|which|actually|i|we|a|an)\b/i.test(person)||
      /\b(?:tell|please|show|ask|hey|today|really|also|now|currently|already|just|always|often|still|apparently|actually|said|says|according|heard|believes|asks|reports|thinks|told|was|is)\b/i.test(person))
    throw Error('Use one named person, one short field and one current value. '+guide);
}
function parseWrite(text){
  if(text.includes('?'))return;
  const explicit=/^actually,? /i.test(text);
  const line=text.replace(/^(?:actually,?|remember that|remember) /i,'');
  let m=/^(.+?)'s (.+?) is (.+)$/i.exec(line);
  if(m)return {person:m[1],field:m[2],value:m[3],explicit};
  m=/^(.+?) (lives in|works as|likes|plays|speaks) (.+)$/i.exec(line);
  if(m){
    const field=({'lives in':'city','works as':'job',likes:'preference',plays:'instrument',speaks:'language'})[fold(m[2])];
    if(m[2].toLowerCase()==='plays')throw Error('Say whether it’s an instrument or a sport. Try “Leo’s instrument is cello.”');
    return {person:m[1],field,value:field==='job'?m[3].replace(/^(?:a|an) /i,''):m[3],explicit};
  }
}
// A single graph supports up to 64 candidates. Padding is removed before
// applying the same abstention and tie policy in both runtimes.
async function scorer(runtime){
  if(!runtime)return async p=>{
    const scores=p.labels.map(v=>{
      let sum=0;
      for(let i=0;i<v.length;i++)sum+=v[i]*p.query[i];
      return sum;
    });
    return p.finish(scores);
  };
  const graph=await runtime.prepare({version:4,nodes:[
    {id:0,op:'input',shape:[1,48]},{id:1,op:'input',shape:[64,48]},
    {id:2,op:'matmul',a:0,b:1,transposed:true}
  ],outputs:[{name:'similarity',id:2}]});
  return async p=>{
    const a=new Float32Array(64*48);
    p.labels.forEach((v,i)=>a.set(v,i*48));
    const result=await graph.run({inputs:{0:p.query,1:a}});
    return p.finish(Array.from(result.outputs.similarity.data).slice(0,p.labels.length));
  };
}

function route(line,names,focus,last) {
  let raw=line.replace(/\b(what|who|where)'s /ig,'$1 is ');
  const other=raw.replace(/^(?:what about|how about|and) /i,'');
  const repeated=other!==raw&&names.find(n=>equal(n,other));
  if(last&&repeated)return {person:repeated,fields:last.slice()};
  const pronouns=raw.match(/\b(?:she|he|they|his|their|her)\b/ig);
  if(pronouns){
    if(!focus||pronouns.length!==1)throw Error('Start with one person’s name.');
    raw=raw.replace(/\bdo they\b/ig,'does they').replace(/\bare they\b/ig,'is they')
      .replace(/\b(?:she|he|they|his|their|her)\b/i,m=>focus+(/^(?:his|their|her)$/i.test(m)?"'s":''));
  }
  for(const person of names.slice().sort((a,b)=>b.length-a.length)){
    const name=new RegExp("(^|\\s)("+literal(person)+")(?='s\\b|\\s|$)",'iu');
    if(!name.test(raw))continue;
    const q=raw.replace(name,(_,space)=>space+'$');
    if(names.some(n=>new RegExp("(^|\\s)"+literal(n)+"(?='s\\b|\\s|$)",'iu').test(q)))throw Error('Ask about one person at a time.');
    if(/^(?:is|are|does|did|has|have|was|were|why|when|how many|what was|where did|do (?!you know))\b/i.test(q))
      throw Error('Ask for a value, for example “What is Mira’s hobby?”');
    // Read familiar questions via the trained conversation planner. A
    // literal custom field always has precedence over a predicted alias.
    const m=/^(?:(?:what|who|which) is |tell me |show me )?\$'s (.+)$/i.exec(q);
    if(m){
      const path=m[1].split(/'s /i);
      if(path.length>1&&fold(path.at(-1))==='name'&&['friend','mentor'].includes(fold(path.at(-2))))path.pop();
      return {person,fields:path};
    }
    const place=/^where (?:does|do) \$(.*?) work$/i.exec(q);
    if(place&&(!place[1]||place[1].startsWith("'s ")))return {person,fields:[...place[1].split(/'s /).filter(Boolean),'workplace']};
    try{
      const p=plan(q);
      if(p.operation==='read'&&p.confidence>=.9&&['friend','mentor'].every(k=>
        p.fields.filter(f=>f===k).length===(q.match(new RegExp('\\b'+k+'\\b','gi'))||[]).length))
        return {person,fields:p.fields};
    }catch{}
    let f=/^(?:what|which|who) (?:does|do) \$(.*?) (play|speak|enjoy|like|prefer|do for work|work as|do)$/i.exec(q);
    if(!f)f=/^where (?:does|do) \$(.*?) (live|work)$/i.exec(q);
    if(f){
      if(f[1]&&!f[1].startsWith("'s "))throw Error(guide);
      return {person,fields:[...f[1].split(/'s /).filter(Boolean),f[2]]};
    }
    const of=/^(?:what|who) is (?:the )?(.+) of \$$/i.exec(q);
    if(of)return {person,fields:of[1].split(/ of (?:the )?/i).reverse()};
    const object=/^what (.+?) does \$(.*?) (?:play|speak|have|like)$/i.exec(q);
    if(object&&(!object[2]||object[2].startsWith("'s ")))
      return {person,fields:[...object[2].split(/'s /).filter(Boolean),object[1]]};
    throw Error(guide);
  }
}

export async function createOpen(runtime=null) {
  const score=await scorer(runtime);
  const grid=createGrid();
  let focus=null,last=null,choice=null;
  function clearContext(){focus=last=choice=null}
  function reset(example=true){
    clearContext();grid.reset();
    if(example)for(const row of stories)grid.teach(...row);
  }
  function save(){return grid.save()}
  function load(data){clearContext();grid.load(data)}
  async function read(person,fields,chosen={}){
    const steps=[];
    const keys=grid.keys();
    if(!fields.length||fields.length>5||fields.some(x=>!label.test(x)))return refuse('Use at most five short field names.');
    let name=person;
    for(const [i,query] of fields.entries()){
      const options=keys.filter(k=>equal(k.subject,name));
      if(!options.length){
        clearContext();
        return {kind:'missing',answer:'Unknown',note:'I have no facts about '+name+'.',steps};
      }
      name=options[0].subject;
      const labels=options.map(item=>item.relation);
      const exact=labels.find(l=>equal(l,query));
      const result=exact||chosen[i]?null:await score(prepare(query,labels));
      const field=chosen[i]||exact||result?.match;
      if(!field){
        const candidates=result.ranking.filter(r=>r.score>=.4).slice(0,2).map(r=>r.label);
        if(candidates.length>=2){
          focus=null;last=null;
          choice={person,fields,chosen,index:i,labels:candidates};
          return {kind:'clarify',answer:'Which field?',note:'“'+query+'” could refer to several facts about '+name+'. Pick a field to continue.',steps,choices:candidates};
        }
        clearContext();
        return {kind:'missing',answer:'Unknown',note:'No confident match for “'+query+'” about '+name+'. Try the exact field name.',steps};
      }
      const hit=grid.probe(name,field);
      steps.push({name,query,field,value:hit.value,rank:hit.rank,similarity:result?.ranking.find(r=>r.label===field)?.score});
      if(!hit.value){
        clearContext();
        return {kind:'missing',answer:'Lost',note:'No current copy of '+name+'’s '+field+' survived.',steps};
      }
      if(i===fields.length-1){
        focus=personLink(field)?(keys.find(k=>equal(k.subject,hit.value))?.subject||null):name;last=fields;choice=null;
        const matches=steps.filter(s=>!equal(s.field,s.query)).map(s=>'“'+s.query+'” → '+s.field);
        return {kind:'answer',answer:hit.value,note:matches.length?'Matched '+matches.join(' and ')+'.':name+'’s '+field+' is '+hit.value+'.',steps};
      }
      name=hit.value;
    }
  }
  async function send(raw){
    try{
      let text=clean(raw).replace(/[.!?]$/,'').trim();
      if(last&&/^and /i.test(text)&&grid.keys().some(k=>equal(k.subject,text.slice(4))))text='What about '+text.slice(4);
      if(!text||text.length>260||/[;.$@%<>?!]/.test(text)||unsure.test(text))throw Error(guide);
      choice=null;
      const draft=raw.trim().endsWith('?')?null:parseWrite(text);
      if(draft){
        const {person,field,value,explicit}=draft;
        validate(person,field,value);
        const old=grid.read(person,field);
        if(old&&!equal(old,value)&&!explicit){
          clearContext();
          return refuse('I kept '+old+'. To replace it, start your sentence with “Actually”.');
        }
        const r=grid.teach(person,field,value);
        focus=personLink(field)||grid.keys().some(k=>equal(k.subject,value))?null:person;last=null;
        return {kind:'stored',answer:r.updated?'Updated':'Remembered',steps:[{name:person,query:field,field,value}],
          note:person+'’s '+field+' is '+value+'. Stored in '+r.copies+' cells.'};
      }
      const names=[...new Set(grid.keys().map(k=>k.subject))];
      const p=route(text,names,focus,last);
      if(!p)throw Error('Use a stored name or teach a fact first. '+guide);
      const result=await read(p.person,p.fields);
      if(result.kind==='reject')clearContext();
      return result;
    }catch(e){clearContext();return refuse(e.message||guide)}
  }
  async function choose(index){
    const c=choice;choice=null;
    if(!c?.labels[index])return refuse(guide);
    return read(c.person,c.fields,{...c.chosen,[c.index]:c.labels[index]});
  }
  return {grid,save,load,reset,send,read,choose};
}
