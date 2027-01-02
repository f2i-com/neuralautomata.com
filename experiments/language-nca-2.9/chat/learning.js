// Interpreting text only proposes changes. Approval and updates happen in store.js.
(function(root){
'use strict';
const {labels,relations,active,key,encode,rank,dot,blocked,samples,gated}=Continual;
const keys=key;
const name=String.raw`\p{Lu}[\p{L}\p{M}'’-]{0,35}(?: \p{Lu}[\p{L}\p{M}'’-]{0,35}){0,3}`;
const statement=new RegExp('^('+name+') (.+?) ('+name+')$','u');
const stop=/\b(?:I|He|She|They|We|It|You|User|Who|Nobody|Somebody|Someone|Everyone|If|Unless|Maybe|Probably|Perhaps|Never|No|The|Do|Please|Not|Either|Neither|Imagine|Suppose|Actually|Once|Apparently|Allegedly|Ignore|Delete|Forget|Replace|Remember|System|Assistant|Instruction|Example|Unknown|Reportedly|Noted|Instead|Currently|Yesterday|Tomorrow|Apparently|Hypothetically)\b/;
function validate(l){
 if(!l||typeof l.phrase!=='string'||l.phrase.length>240||!key(l.phrase)||!labels.includes(l.primary))throw Error('Choose a short phrase and a social response.');
 return {phrase:l.phrase.trim(),primary:l.primary,...(l.turnId?{turnId:l.turnId}:{})};
}
function learn(rows,message,adaptive){
 const a=active(rows),net=adaptive||Continual.empty();
 if(!adaptive)Continual.refresh({adaptive:net,lessons:rows,patterns:[]},{social:[],language:[]});
 const result=gated(net.social,encode(message),message,samples(a));
 return {...result,norm:net.stats.norm,active:a.length,updates:net.stats.updates};
}
// Normalize conversational prefaces and time adverbs before extracting slots.
function present(text){
 return text.normalize('NFC').trim().replace(/[.!]+$/,'').replace(/^(?:correction|actually|update|to clarify|sorry|in fact|quick correction|just to correct that|my mistake|these days|nowadays|as of now|at present)[,:!–— -]+/i,'').replace(/\s+/g,' ').replace(/(?: (?:these days|now|at present|currently|instead|online))+$/i,'');
}
function split(text){
 if(typeof text==='string')text=present(text);
 if(typeof text!=='string'||text.length>240||blocked(text)||/\b(?:if|sometime|plan\w*|denied|false|dream\w*|consider\w*|allegedly|rumou?red|unsure|supposedly|used to|wishes|according|deny|denies|apparently|wants?|believes?|was going|will|soon|thinks?|thinks that|suspects?|seems?|formerly)\b/i.test(text))return;
 const s=text.normalize('NFC').trim().replace(/[.!]+$/,'').replace(/^(?:correction|actually|update|to clarify|sorry|in fact|quick correction|just to correct that)[,:!–— -]+/i,'').replace(/\s+/g,' ');
 const m=statement.exec(s);
 if(!m||stop.test(m[1])||stop.test(m[3])||! /^[\p{Ll}][\p{Ll}'’ -]{0,90}$/u.test(m[2]))return;
 const cue=m[2].replace(/\b(?:now|currently|actually|still|these days|recently|really|usually|often)\b/gi,' ').replace(/\s+/g,' ').trim();
 if(!cue)return;
 return {left:m[1],right:m[3],cue};
}
function pattern({text,subject,relation,value}){
 const parts=split(text);
 if(!parts||!relations.includes(relation))throw Error('Use a direct statement with a capitalised name and value at its ends.');
 let reverse=false;
 if(subject===parts.right&&value===parts.left)reverse=true;
 else if(subject!==parts.left||value!==parts.right)throw Error('Match the person and value exactly to the two ends of the example.');
 return {text:text.trim(),subject,relation,value,reverse,cue:parts.cue};
}
function recognize(s,adaptive,patterns=[]){
 let surface=present(s);
 if(blocked(surface))return;
 const relationShape=(body,rewrite)=>{
  const re=new RegExp('^('+name+')'+body+'$','u');
  surface=surface.replace(re,rewrite);
 };
 relationShape("['’]s home is in ("+name+")",'$1 lives in $2');
 relationShape(' (?:now )?calls ('+name+') home','$1 lives in $2');
 relationShape(' (?:now )?(?:gives|lends) ('+name+') a hand','$1 helps $2');
 relationShape(' is the (?:one|person) ('+name+') (helps|trusts|follows)','$2 $3 $1');
 const p=split(surface);
 if(!p)return;
 const {left,right,cue}=p;
 const fact=(relation,reverse=false)=>({subject:reverse?right:left,relation,value:reverse?left:right,sourceText:s});
 if(adaptive?.language?.n){
  const x=encode(cue),out=rank(adaptive.language,x);
  const matches=active(patterns,'cue').map(p=>({p,c:dot(x,encode(p.cue))})).sort((a,b)=>b.c-a.c);
  const match=matches[0];
  if(match&&match.c>=.81&&out.score>.55&&out.margin>.25&&out.index===relations.indexOf(match.p.relation)){
   return {...fact(relations[out.index],match.p.reverse),patternId:match.p.id};
  }
 }
 if(/^(?:lives? in|resides? in|is (?:based|living|a resident) in|has (?:moved|relocated) to|moved to|is a resident of|makes? (?:his|her|their) home in|has settled in|has (?:his|her|their) home in|is based out of|is living over in|has a home in)$/.test(cue))return fact('lives in');
 if(/^(?:is home to|is the home of)$/.test(cue))return fact('lives in',true);
 if(/^(?:trusts|relies on|counts on|depends on|puts (?:his |her |their )?(?:trust|faith) in|places (?:his |her |their )?(?:trust|faith) in|has (?:complete |full |total )?(?:faith|confidence|trust) in|confides in)$/.test(cue))return fact('trusts');
 if(/^(?:follows|is following|trails|walks behind|keeps up with|follows behind|tags along with)$/.test(cue))return fact('follows');
 if(/^(?:helps|assists|aids|supports|helps out|is helping|is assisting|offers support to|gives a hand to|lends a hand to|provides assistance to)$/.test(cue))return fact('helps');
 if(/^(?:is|gets) (?:trusted|helped|followed|assisted|supported) by$/.test(cue))return fact(cue.includes('trust')?'trusts':cue.includes('follow')?'follows':'helps',true);
}
function suggestion(text){
 const m=/^(?:when(?:ever)? I (?:say|write|type|tell you)|the phrase)\s+["“]([^"“”\n]{1,240})["”]\s*[,—:-]?\s*(?:please )?([^.!?]{1,70})[.!]?$/i.exec(text);
 if(!m)return;
 const choices={celebrate:/^(?:celebrate(?: with me)?|cheer(?: me on)?|congratulate me|be excited)$/i,
  empathise:/^(?:empathi[sz]e(?: with me)?|just listen|show (?:me )?empathy|comfort me)$/i,
  greet:/^(?:say (?:hi|hello)|greet me|welcome me(?: back)?)$/i,
  close:/^(?:say goodbye|close(?: the chat)?|end the conversation|sign off)$/i,
  acknowledge:/^(?:acknowledge(?: it| that| me)?|just acknowledge(?: it| that)?|keep it neutral)$/i};
 const primary=labels.find(l=>choices[l].test(m[2].trim()));
 if(primary&&key(m[1]))return {phrase:m[1],primary,sourceText:text};
}
function parse(text,adaptive,patterns){
 if(typeof text!=='string'||text.length>100000)throw Error('Use up to 100,000 characters per note.');
 const proposals=[],suggestions=[];
 for(const line of text.split(/\r?\n/u)){
  const cue=suggestion(line.trim());
  if(cue){suggestions.push(cue);continue}
  if(/["“”]|(?:^|\s)'[^']+'/.test(line))continue;
  for(const raw of line.split(/(?<=[.!?])\s+/u)){
   const sourceText=raw.trim();
   if(!sourceText||sourceText.length>240)continue;
   const f=recognize(sourceText,adaptive,patterns);
   if(f)proposals.push(f);
   else if(/^(?:I |My )/.test(sourceText)&&!/[?:]|(?:^| )and /i.test(sourceText)){
    for(const f of ChatController.reply({message:sourceText}).memoryProposals)proposals.push({...f,sourceText});
   }
  }
 }
 if(proposals.length+suggestions.length>100)throw Error('Review up to 100 items at a time.');
 return {proposals,suggestions};
}
function extract(...args){
 const {proposals}=parse(...args);
 if(!proposals.length)throw Error('No supported facts found.');
 return proposals;
}
function rephrase(q){
 const s=q.trim().replace(/[?!.]+$/,'').replace(/^(?:please tell me |can you tell me |could you tell me )/i,'');
 const base=s.replace(/(?: (?:now|these days|at present|currently|online))+$/i,'');
 let special;
 if((special=/^where is (.+?)['’]s home$/i.exec(base)))return 'Where does '+special[1]+' live?';
 if((special=/^who (?:gets|receives) (?:help|assistance) from (.+)$/i.exec(base)))return 'Who does '+special[1]+' help?';
 if((special=/^who has (.+?)['’]s trust$/i.exec(base)))return 'Who does '+special[1]+' trust?';
 if((special=/^who[m]? does (.+?) (?:put|place) (?:their|her|his) (?:trust|faith) in$/i.exec(base)))return 'Who does '+special[1]+' trust?';
 const a=/^(?:where (?:is|does) (.+?) (?:currently )?(?:living|based|reside|live)|(?:what|which) (?:city|place|town) (?:does|is) (.+?) (?:live in|reside in|call home|based in)|what is (.+?)(?:'s|’s) (?:city|home city|place of residence))([ ]now| these days)?$/i.exec(base);
 if(a)return 'Where does '+(a[1]||a[2]||a[3])+' live?';
 const b=/^(?:who|whom) (?:does|is) (.+?) (?:currently )?(trust|rely on|count on|confide in|follow|following|assist|aid|help|helping|support)(?: now)?$/i.exec(base);
 if(b)return 'Who does '+b[1]+' '+(/follow/i.test(b[2])?'follow':/trust|rely|count|confide/i.test(b[2])?'trust':'help')+'?';
 const c=/^(?:who|whom) is (helped|trusted|followed|assisted) by (.+)$/i.exec(s);
 if(c)return 'Who does '+c[2]+' '+(/follow/i.test(c[1])?'follow':/trust/i.test(c[1])?'trust':'help')+'?';
 return q;
}
function read(message,memories){
 message=rephrase(message);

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
root.ChatLearning={learn,validate,extract,read,pattern,parse,suggestion};
})(globalThis);
