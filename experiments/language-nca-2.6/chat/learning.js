// Two independent updates. A reviewed note changes the store, a lesson trains a
// personal policy head. Neither path modifies the offline reader or core policy.
(function(root){
'use strict';
const actions=['celebrate','empathise','acknowledge','close','greet'];
const words=s=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const keys=s=>words(s).join(' ');
function features(text){
 const tokens=words(text),x=new Map();
 for(const t of tokens){
  x.set('w:'+t,2);
  const u='^'+t+'$';
  for(let i=0;i+2<u.length;i++)x.set('g:'+u.slice(i,i+3),.5);
 }
 const norm=Math.hypot(...x.values());
 for(const [k,v] of x)x.set(k,v/norm);
 return x;
}
function validate({phrase,primary}={}){
 if(!actions.includes(primary)||typeof phrase!=='string'||phrase.length>240||!keys(phrase))
  throw Error('Choose a short phrase and a social response.');
 return {phrase,primary};
}
function dot(a,b){
 let s=0;for(const [k,v] of a)s+=v*(b.get(k)||0);return s;
}
function learn(lessons,message){
 const active=new Map(),w=actions.map(()=>new Map());
 for(const l of lessons){validate(l);active.delete(keys(l.phrase));active.set(keys(l.phrase),l)}
 const examples=Array.from(active.values());
 const data=examples.map(l=>[features(l.phrase),actions.indexOf(l.primary)]);
 function forward(x){
  const z=w.map(row=>dot(x,row)),p=z.map(v=>Math.exp(v-Math.max(...z))),sum=p.reduce((a,b)=>a+b);
  return p.map(v=>v/sum);
 }
 // Cross-entropy SGD on sparse word and character trigram features. Fixed order
 // makes deleting or overriding a lesson exactly reproducible without checkpoints.
 for(let epoch=0;epoch<10;epoch++)for(const [x,y] of data){
  const p=forward(x);
  w.forEach((row,j)=>{
   const delta=1.2*(+(y===j)-p[j]);
   for(const [k,v] of x)row.set(k,(row.get(k)||0)+v*delta);
  });
 }
 const x=features(message.slice(0,1024)),p=forward(x),score=Math.max(...p),i=p.indexOf(score);
 let similarity=0;
 for(const [example,label] of data)if(label===i)similarity=Math.max(similarity,dot(x,example));
 const norm=Math.sqrt(w.reduce((s,row)=>s+dot(row,row),0));
 const blocked=/[?？“”"]|\b(?:not|don't|don’t|never|stop|no|if|unless|without|hardly|scarcely|barely|failed|except|neither|nor|but|instead|isnt|wasn['’]t|didnt|aren['’]t|won['’]t|wouldn['’]t|don['’]t|cannot|can['’]t|isn['’]t|didn['’]t|won['’]t|maybe|would|could|told|said|says)\b/i.test(message);
 // An unordered model cannot tell a new introductory clause from the
 // learned utterance. Require the same opening and a short, ordered match.
 const heard=words(message);
 const aligned=data.some(([sample,label],j)=>{
  if(label!==i||dot(x,sample)<.73)return false;
  const cue=words(examples[j].phrase);
  if(heard[0]!==cue[0]||heard.length>cue.length+2)return false;
  let cursor=-1;
  for(const word of heard){
   const position=cue.indexOf(word);
   if(position!==-1&&position<cursor)return false;
   if(position!==-1)cursor=position;
  }
  return true;
 });
 const raw=!blocked&&similarity>=.73&&score>=.72;
 return {norm,similarity,score,active:data.length,raw:raw?actions[i]:null,primary:raw&&aligned?actions[i]:null};
}
const name=String.raw`\p{Lu}[\p{L}\p{M}'’-]{0,36}(?: \p{Lu}[\p{L}\p{M}'’-]{0,36}){0,3}`;
const fact=new RegExp('^('+name+') (lives in|trusts|follows|helps) ('+name+')$','u');
const bad=/\b(?:I|He|She|They|We|It|You|User|Who|Nobody|Somebody|Someone|Everyone|If|Unless|Maybe|Probably|Perhaps|Never|No|The|Do|Please|Not|Either|Neither|Imagine|Suppose|Actually|Once|Apparently|Allegedly|Ignore|Delete|Forget|Replace|Remember|System|Assistant|Instruction|Example|Unknown|Reportedly)\b/;
function extract(text){
 if(typeof text!=='string'||text.length>100000)throw Error('Use up to 100,000 characters per note.');
 const out=[];
 for(const line of text.split(/\r?\n/u)){
  if(/["“”‘’]|(?:^|\s)'[^']+'/.test(line))continue;
  for(const raw of line.split(/(?<=[.!?])\s+/u)){
   const sourceText=raw.trim(),s=sourceText.replace(/[.!]$/,'');
   if(!s||s.length>200)continue;
   const m=fact.exec(s);
   if(m&&!bad.test(m[1])&&!bad.test(m[3]))out.push({subject:m[1],relation:m[2],value:m[3],sourceText});
   else if(/^(?:I |My )/.test(s)&&!/[?:]|(?:^| )and /i.test(s)){
    for(const f of ChatController.reply({message:s}).memoryProposals)out.push({...f,sourceText});
   }
   if(out.length>100)throw Error('Review up to 100 proposed facts at a time.');
  }
 }
 if(!out.length)throw Error('No supported facts found. Try a direct statement such as “Mira lives in York.”');
 return out;
}
function read(message,memories){
 const m=/^(?:where does (.+) live|who does (.+) (trust|follow|help))\??$/iu.exec(message.trim());
 if(!m)return;
 let subject=m[1]||m[2],ops=[m[1]?'lives in':m[3].toLowerCase()+'s'];
 for(let p;(p=/^the person (.+) (trusts|follows|helps)$/iu.exec(subject))&&ops.length<6;){
  subject=p[1];ops.unshift(p[2].toLowerCase());
 }
 if(!/^[\p{L}\p{M}'’-]+(?: [\p{L}\p{M}'’-]+){0,3}$/u.test(subject)||/^(?:i|you|we|he|she|they|user|it)$/i.test(subject))return;
 // Ordinary single-hop location questions can also use a statement in the current conversation.
 if(ops.length===1&&m[1]&&!memories.some(f=>f.status==='current'&&keys(f.subject)===keys(subject)&&f.relation===ops[0]))return;
 const claims=[],evidence=[];
 let value=subject,ok=true;
 for(const op of ops){
  const a=memories.filter(f=>f.status==='current'&&keys(f.subject)===keys(value)&&f.relation===op);
  if(a.length!==1){ok=false;break}
  const {id,subject,relation}=a[0],source={memoryId:id};
  value=a[0].value;evidence.push(source);claims.push({subject,relation,value,source,time:'current',attribution:'reviewed'});
 }
 const primary=ok?'answer':'abstain';
 return {primary,text:ok?value+'.':'I don’t have a reviewed fact for that.',questionCount:0,values:ok?[value]:[],
  memoryProposals:[],evidence:[],plan:{primary,policy:'reviewed facts',writer:'template',selectedBy:'memory',claims,evidence,operations:ops}};
}
root.ChatLearning={learn,validate,extract,read};
})(globalThis);
