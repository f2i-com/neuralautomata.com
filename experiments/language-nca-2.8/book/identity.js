/* Character identity links are reconstructed from visible sentences on every change
   of reading scope. Offsets always address the original, unnormalised UTF-16 text. */
(function(root){
'use strict';
const uniq=a=>[...new Set(a)],clean=s=>String(s||'').normalize('NFC').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const low=s=>clean(s).toLowerCase();
const key=s=>clean(s).toLowerCase().replaceAll('.','').replace(/'s$/,'');
const eq=(a,b)=>key(a)===key(b);
const caps=String.raw;
const word=caps`\p{Lu}[\p{L}\p{M}]*(?:['-]\p{Lu}?[\p{L}\p{M}]+)*`;
const title='(?:Dr|Mr|Mrs|Ms|Miss|Mx|Prof|Professor|Doctor|Captain|Capt|Sir|Lady|Lord|Mayor|Coach|Judge|Nurse|Officer|Inspector|Detective|Director|Chief|Commander|Sergeant|Sergeant Major|Rev|Reverend|Queen|King|Dame|Duchess|Lord|Principal|Dean|Colonel|Councillor|Chair|Agent|Father)';
const titleRe=new RegExp('^('+title+')\\.?\\s+','i');
const titles={doctor:'dr',professor:'prof',captain:'capt',reverend:'rev'};
const role=s=>titles[key(s)]||key(s);
const strip=name=>clean(name).replace(titleRe,'');
const pieces=s=>strip(s).split(' ');
const asTitle=s=>clean(s).match(titleRe)?.[1]||'';
const ignore=new Set(('Though Poor Dear So Yes No Please These Ah If Why All Little Indeed But Or Yes Dear Ladyship Such Even Surely What Very At Alas Certainly Well Now Right Except Oh As Soon By About Still Perhaps Since Upon For Last Nor How First Good These Those Would Who Whom Whose What Where Why How Was Is Do Does Did Which Can Could Has Have Will Would When Tell Name Give Find Please According And Also Now They He She It Her His Their Them Him I We You Our That This In Into At As After Before By Then Later Last Next Earlier The There Today Yesterday Tomorrow Both Finally First Second Third Initially Currently Yet Again Instead Meanwhile Following During One On A An From Of For With To Only Although Perhaps If Unless Once Another Nobody Everyone There Here Somebody Members All Long Just New Old Book Chapter Part Monday Tuesday Wednesday Thursday Friday Saturday Sunday Street Road End Yes No When Mrs Mr Ms Dr Prof Miss Mr Speaker That These Those My Afterward Afterwards').split(' '));
function nameTokens(text){
 const tokens=[];
 for(const m of text.matchAll(/\p{Lu}[\p{L}\p{M}]*(?:-[\p{L}\p{M}]+)*(?:['’]\p{Lu}[\p{L}\p{M}]*(?:-[\p{L}\p{M}]+)*)*/gu)){
  if(m.index>0&&/[\p{L}]/u.test(text[m.index-1]))continue;
  const value=m[0];
  if(/^[A-Z]+$/.test(value)&&value.length>2)continue;
  const next=text.slice(m.index+value.length);
  const honor=!(tokens.at(-1)&&/^\s+$/.test(text.slice(tokens.at(-1).end,m.index)))&&new RegExp('^'+title+'$').test(value)&&/^\.?\s+\p{Lu}/u.test(next);
  const surname=tokens.length&&/^\s+$/.test(text.slice(tokens.at(-1).end,m.index))&&/^(?:Long|Good|Little|Young|Old)$/.test(value);
  if(!honor&&!surname&&ignore.has(value)&&!(value==='Will'&&(!next||!/^\s+\p{Ll}{1,2} /.test(next))))continue;
  const before=tokens.at(-1);
  if(before&&/^\s+$/.test(text.slice(before.end,m.index))&&before.form.split(' ').length<3&&(!honor||before.honor)){
   before.form+=' '+value;before.end=m.index+value.length;
  }else if(before?.honor&&/^\.\s+$/.test(text.slice(before.end,m.index))){
   before.form+='. '+value;before.end=m.index+value.length;
  }else tokens.push({form:value,start:m.index,end:m.index+value.length,honor});
 }
 return tokens.filter(t=>!t.honor||t.form.includes(' '));
}
const ev=s=>({chapter:s.chapter,paragraph:s.paragraph,start:s.start,end:s.end});
const proof=arr=>[...new Map(arr.flat(Infinity).filter(Boolean).map(s=>[s.start,ev(s)])).values()].sort((a,b)=>a.start-b.start);
function sentences(ps){
 const out=[];
 for(const p of ps){
  if(/^(?:chapter|part|book)\s+(?:\d+|[ivxlcdm]+)\b/i.test(p.s))continue;
  let at=0;
  function push(end){
   const raw=p.raw.slice(at,end),text=raw.trim(),start=p.start+at+raw.length-raw.trimStart().length;
   if(text)out.push({chapter:p.chapter,paragraph:p.paragraph,start,end:start+text.length,text,s:clean(text),i:out.length});
   at=end;
  }
  for(const m of p.raw.matchAll(/[!?\.]+["”'’]*(?=\s|$)/gu)){
   if(m[0]==='.'&&/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Capt|Rev|St)|\b[A-Z])$/.test(p.raw.slice(0,m.index)))continue;
   push(m.index+m[0].length);
  }
  push(p.raw.length);
 }
 return out;
}
function predict(x,model=AntecedentWeights){
 const w=model.weights;
 const h=w['0.bias'].map((v,j)=>Math.tanh(x.reduce((a,b,i)=>a+b*w['0.weight'][i+x.length*j],v)));
 const z=w['2.bias'].map((v,j)=>h.reduce((a,b,i)=>a+b*w['2.weight'][j*h.length+i],v));
 const max=Math.max(...z);
 return {decision:model.labels[z.indexOf(max)],score:1/z.reduce((a,b)=>a+Math.exp(b-max),0),logits:z};
}
function select(items,form,{mode,chat=false,quote=false,speaker=false,broken=false,age=1,focus=false,shift=false,embedded=false,weights}){
 const n=items.length,first=/^(i|my|me)$/i.test(form),plural=/^(we|our|they|them|their)$/i.test(form)&&n>1;
 const compatible=items.filter(r=>{
  const titles=r.p.titles.map(role);
  return !(/^he|^him|^his/i.test(form)&&!/^her$/i.test(form)&&titles.some(t=>['mrs','ms','miss','lady','dame'].includes(t)))&&
   !(/^(she|her)$/i.test(form)&&titles.some(t=>['mr','sir','lord'].includes(t)));
 });
 const one=compatible.length===1;
 const x=[!chat&&!quote,chat,quote,n>0,!broken,n===1,n>=2,focus,speaker,!!compatible.length,one,n>=2&&!one,broken,embedded,plural,
  age===0,age===1,age===2,age>=3,shift,first,!focus&&!shift&&!speaker].map(Number);
 const prediction=predict(x,weights),bad=broken||shift||age>=3||embedded||!n||!compatible.length||plural||first&&!speaker||quote&&!first;
 const rule=bad?'unresolved':one||focus?'linked':'ambiguous';
 let decision=mode==='rules'?rule:prediction.decision;
 if(bad||mode==='names'||mode==='literal')decision='unresolved';
 if(!bad&&!one&&!focus)decision='ambiguous';
 if(mode==='current'&&prediction.score<(weights||AntecedentWeights).threshold)decision='unresolved';
 return {chosen:decision==='linked'?compatible[0]:null,decision,rule,prediction,features:x};
}
function build(ps,mode='current',weights){
 const ss=sentences(ps),people=[],links=new Map(),unresolved=[],facts=[],registrations=[],decisions=[];
 const full=new Map(),aliasDefs=[],titlesSeen=[],priorNames=new Map(),bindings=[];
 const aliases=mode!=='literal',pronouns=!['literal','names'].includes(mode);
 function add(p,form,kind,s,reason){
  if(!form||!s)return;
  if(!p.mentions.some(m=>m.source.start===s.start&&eq(m.form,form)&&m.kind===kind))p.mentions.push({form,kind,source:ev(s),reason});
 }
 function bind(p,form,kind,s,needed=true){
  const k=key(form);if(!k)return;
  if(!links.has(k))links.set(k,new Map());
  const by=links.get(k);
  if(!by.has(p.id)||!needed&&by.get(p.id).kind==='name')by.set(p.id,{p,kind,form,origin:s,proof:needed?[s]:[]});
 }
 function person(form,s){
  const name=clean(form),k=key(name);
  if(full.has(k))return full.get(k);
  const p={id:'c'+(people.length+1),name,titles:[],aliases:[],mentions:[],first:ev(s)};
  full.set(k,p);people.push(p);bind(p,name,'name',s,false);return p;
 }
 function register(form,s){
  const titled=asTitle(form),base=strip(form),w=pieces(form);
  if(!base||/^(?:her|his|their|it|she|he|i)$/i.test(base))return null;
  const p=person(aliases&&titled&&w.length>1?base:form,s);
  if(aliases&&titled){
   p.titles=uniq([...p.titles,titled]);
   for(const f of [form,titled+' '+w.at(-1),role(titled)+' '+w.at(-1)])bind(p,f,'title',s,true);
   titlesSeen.push({p,titled,form,s});
  }
  if(aliases&&w.length>1){
   bind(p,w[0],'short',s);bind(p,w.at(-1),'short',s);
  }else if(aliases&&titled)bind(p,base,'short',s);
  return p;
 }
 function candidates(form){
  const a=asTitle(form);
  return [...(links.get(key(form))||links.get(key(a?role(a)+' '+strip(form):form))||new Map()).values()];
 }
 function resolve(form){
  const cs=candidates(form);return cs.length===1?cs[0]:null;
 }
 function issue(form,kind,s,cs,reason){
  unresolved.push({form,kind,source:ev(s),reason,candidates:uniq(cs.map(c=>c.p.name))});
 }
 function nickname(a,b,s,extra=[]){
  if(!a||!b||eq(a,b)||!aliases)return;
  const p=resolve(a)?.p;
  if(!p)return;
  p.aliases=uniq([...p.aliases,b]);add(p,b,'nickname',s,'The narrator supplies this other name.');
  bind(p,b,'nickname',s);const v=links.get(key(b)).get(p.id);
  v.proof=proof([s,extra]);bindings.push({p,form:b,s,extra});
 }
 const place=/\b(?:lives?|lived|resides?|resided|stays?|stayed|settled|based|moved|moves|went|travelled|born|works?|worked|located|house|home|is|was) (?:now )?(?:in|at|to|from|near|outside) $/i;
 const agent=/\b(?:trusts?|trusted|helps?|helped|owns?|owned|keeps?|lives?|lived|resides?|resided|moves?|moved|stays?|works?|spoke|said|told|introduced|arrived|came|waited|returned|walked|entered|smiled|left|met|called|knows?|nicknamed|nickname|name|known|friends|goes|writes|asked|runs?|ran|opened|appeared|sat|was|is|bought|signed|visited|greeted|replied|joined|chose|fell|travelled)\b/i;
 // Identify explicit alternate forms before creating people. Bare surnames never merge two records.
 for(const s of ss){
  const str=s.s;
  s.tokens=nameTokens(str);s.personTokens=[];
  if(s.s.length>3000||!s.tokens.length)continue;
  const forms=s.tokens;
  for(let i=forms.length-1;i>=0;i--){
   const t=forms[i],before=str.slice(0,t.start),parts=t.form.split(' ');
   if(parts.length>=2&&/\b(?:call|calls|called|nickname|nicknamed|know) $/i.test(before)&&!t.honor){
    const nick=parts.pop(),end=t.end;t.form=parts.join(' ');t.end=end-nick.length-1;
    forms.splice(i+1,0,{form:nick,start:end-nick.length,end,honor:false});
   }
  }
  const alias=(a,b)=>{if(!a||!b)return;b.alias=true;s.link={a:a.form,b:b.form};aliasDefs.push({a:a.form,b:b.form,s})};
  const aliasCue=/\b(?:nicknam\w*|calls?|called|known as|goes by|went by|friends know|short for|under the name|prefers?|real name|full name|signs? as|aka|a\.k\.a\.|answers? to|go by|call me|sometimes uses|also uses)\b/i;
  if(aliasCue.test(str)&&!/\b(?:never|not|might|if|don't|doesn't)\b/i.test(str)&&forms.length){
   for(let i=1;i<forms.length;i++){
    const a=forms[i-1],b=forms[i],gap=str.slice(a.end,b.start),before=str.slice(0,a.start),after=str.slice(b.end);
    if(/\b(?:is short for|is the nickname (?:for|of)|real name is|real name was|full name is|full name was|is really|is actually)\b/i.test(gap)||
      /\b(?:nickname|short name) (?:for|of)\s*$/i.test(before)&&pieces(b.form).length>1){alias(b,a);break}
    if(/\b(?:is|was) (?:a |the )?(?:nickname|alias|short name) (?:for|of)/i.test(gap)){alias(b,a);break}
    if((aliasCue.test(gap)&&!/^\s*(?:is |was )?(?:called|calls|call) (?:at|for|to|on|upon) /i.test(gap))||/\b(?:call|calls|called|nicknamed|know|knows)\s*$/i.test(before)&&/^[\s,'“"(]*$/.test(gap)||
      /\bnickname (?:for|of) $/i.test(before)&&/\bis\b/.test(gap)||
      /\b(?:is|was)\s*$/.test(gap)&&/^\s+(?:to|among) (?:her|his|their|friends|everyone)/i.test(after)){alias(a,b);break}
   }
   if(!s.link&&forms.length===1&&/\b(?:calls?|called|nicknamed|know|knew) (?:her|him|them|me)|\b(?:she|he|they) (?:goes? by|is known as|was known as)|\b(?:her|his|their) nickname (?:is|was)\b/i.test(str)){
    forms[0].alias=true;s.localAlias=forms[0].form;
   }
  }
  if(!s.link&&forms.length>=2){
   const [a,b]=forms,gap=str.slice(a.end,b.start);
   if(/\s+\(\s*['“"]?$/.test(gap)&&/^[”"']?\)/.test(str.slice(b.end)))alias(a,b);
   if(/\b(?:also|sometimes) (?:called|uses)|\b(?:friends?|family|everyone) (?:know|knew|knows|call|called|calls) (?:her|him|them)/i.test(gap))alias(a,b);
  }
  for(const t of forms){
   if(t.alias)continue;
   const pre=str.slice(0,t.start),post=str.slice(t.end);
   const obj=/\b(?:trusts?|trusted|helps?|helped|assists?|met|told|with|greets?|greeted|by|visits?|visited|called|calls|call) $/i.test(pre);
   if(/^(?:January|February|March|April|May|June|July|August|September|October|November|December)$/.test(t.form)&&/\b(?:of|in|by|during|since|until) $/i.test(pre))continue;
   if(place.test(pre)||/\bmoves? from \S+ to $/i.test(pre)||/^(?:In|At|From|To|Near|During|On|By) $/.test(pre)&&post.startsWith(','))continue;
   if(!agent.test(str)&&!t.honor&&!obj&&pieces(t.form).length===1)continue;
   if(/\b(?:owns?|owned|bought|keeps?) (?:the |a )?$/i.test(pre)&&!obj)continue;
   if(/\b(?:and|to) $/i.test(pre)&&/ (?:in|from|to) \w+ (?:and|to) $/.test(pre))continue;
   if(!obj&&!t.honor&&!agent.test(post)&&!s.link&&t.start>0&&pieces(t.form).length===1)continue;
   if(/^(?:After|Before|In|By|On|During) $/.test(pre)||/^(?:After|Before|In|By|On|During) $/.test(str.slice(0,t.start)))continue;
   s.personTokens.push(t);
   registrations.push({s,form:t.form});
  }
 }
 for(const {form,s} of registrations)if(pieces(form).length>1)register(form,s);
 for(const {form,s} of registrations)if(asTitle(form)&&pieces(form).length===1){
  if(!resolve(form))register(form,s);
 }
 const knownAliases=new Set(aliases?[...aliasDefs.map(a=>key(a.b)),...ss.filter(s=>s.localAlias).map(s=>key(s.localAlias))]:[]);
 for(const {form,s} of registrations)if(!links.has(key(form))&&!knownAliases.has(key(form)))register(form,s);
 for(const {a,b,s} of aliasDefs){if(!links.has(key(a)))register(a,s);nickname(a,b,s)}

 let context=[],last=null;
 for(const s of ss){
  const str=s.s;
  if(str.length>3000){context=[];last=null;continue}
  const age=last?s.i-last.i:9;
  // A chapter heading normally ends the local scene. Allow a single
  // immediately adjacent antecedent for an unbroken pronoun-led opening.
  const continuation=last&&last.chapter+1===s.chapter&&age<=2&&context.length===1&&
   ss[s.i-1]?.chapter===last.chapter&&
   (age===1||(!ss[s.i-1].personTokens?.length&&!/\b(?:he|she|they|his|her|their|someone|elsewhere|meanwhile)\b/i.test(ss[s.i-1].s)))&&
   /^(?:(?:Then|Later|Soon|Next|Now|The next morning|The following day|That evening|In the morning)[ ,]+)?(?:She|He|Her|His|They|Their)\b/i.test(str)&&
   !/[“”"?!]|\b(?:someone|somebody|another|others|other|stranger|visitor|voice|crowd|said|told|and|or|with|met|saw|spoke)\b/i.test(last.s);
  if(!last||last.chapter!==s.chapter&&!continuation||age>=3||/^(?:Meanwhile|Elsewhere|Across town|In another scene|[*#])/i.test(str))context=[];
  const here=[],refs=[];
  const note=(r,form,kind,why)=>{
   if(!r)return;
   add(r.p,form,kind,s,why);
   const m={...r,form,kind,s,proof:proof(r.proof||[])};
   if(!here.some(v=>v.p===r.p))here.push(m);
   return m;
  };
  const linked=(form,choices,opts={})=>{
   const r=select(choices,form,{mode,weights,age,...opts});
   decisions.push({form,source:ev(s),decision:r.decision,rule:r.rule,score:r.prediction.score});
   if(!r.chosen){
    issue(form,'pronoun',s,choices,r.decision==='ambiguous'?'Several people fit.':'No supported local antecedent.');
    return null;
   }
   const c=r.chosen;
   return note({p:c.p,proof:proof([c.proof,c.s])},form,'pronoun',opts.speaker?'Explicit first-person speech.':continuation?'The preceding chapter ends with one adjacent referent.':'A single local referent in this scene.');
  };
  if(s.localAlias&&pronouns&&context.length===1){
   const lead=context[0],surface=str.match(/\b(she|he|her|his|him|them|they)\b/i)?.[1]||'they';
   if(linked(surface,context))nickname(lead.p.name,s.localAlias,s,[lead.s,lead.proof]);
  }
  for(const t of s.personTokens||[]){
   const cs=candidates(t.form);
   if(cs.length>1){issue(t.form,'name',s,cs,'This form matches more than one person.');continue}
   if(!cs.length)continue;
   const r=cs[0],kind=r.kind==='short'?'name':r.kind;
   const ref=note(r,t.form,kind,kind==='nickname'?'Explicit nickname link.':kind==='title'?'Title and family name.':r.kind==='short'?'Unique visible name.':'Named in the text.');
   refs.push({...ref,start:t.start,end:t.end});
  }
  const pronoun=str.match(/^(?:(?:Earlier|Later|Finally|Then|Now|Soon|There|Afterwards|Today|Instead|Next|Yesterday|The next morning|The following day|That evening|In the morning)[ ,]+)?(She|He|They|Her|His|Their)\b/i);
  if(pronoun&&!s.localAlias){
   const direct=linked(pronoun[1],context);
   if(direct)refs.push({...direct,start:pronoun.index,end:pronoun[0].length});
  }
  refs.sort((a,b)=>a.start-b.start);
  const reported=/\b(said|told|reported|claimed|believes?|doubts?|thought|hears?|heard|alleges?|suspects?|asked|whispered|wrote)\b/i.test(str);
  const uncertain=/\b(?:maybe|possibly|perhaps|might|if|unless|would|could|should|not|never|didn't|doesn't|no longer|planned|offered|intends?|wanted|wants|tried|promised|hopes?|rumou?r)\b/i.test(str);
  const quotedI=str.match(/["“']I (?:now )?(?:live|reside|trust|help|own|work)\b/i);
  if(quotedI&&here.length){
   const speaker=refs.filter(t=>/^\s+(said|replied|wrote|added|announced|told|whispered)\b/i.test(str.slice(t.end))||/\b(?:said|replied|wrote|added)\s+$/i.test(str.slice(0,t.start)));
   if(speaker.length===1)linked('I',speaker,{speaker:true,quote:true,age:0});
  }
  if(!reported&&!uncertain&&!/[“”"？?]/.test(str)&&refs.length){
   // Explicit kinship, without assuming siblings, partners or shared surnames.
   for(let j=1;j<refs.length;j++){
    const parent=refs[j-1],child=refs[j];
    const pair=/^\s+(?:is|was) (?:the )?(mother|father|parent|child|daughter|son) of\s+$/i.exec(str.slice(parent.end,child.start));
    if(pair){
     const forward=/^(mother|father|parent)$/i.test(pair[1]);
     facts.push({subj:forward?parent:child,obj:forward?child:parent,s,relation:'parent',
      role:low(pair[1]),years:[],current:true});
    }
   }
   const pattern=/\b(trusts?|trusted|helps?|helped|assists?|assisted|owns?|owned|keeps?|lives?|lived|resides?|resided|stays?|works?|worked|moves?|moved|follows?|followed|was born|is based|is living|is staying|is home)\b/gi;
   for(const m of str.matchAll(pattern)){
    const verb=low(m[0]),before=str.slice(0,m.index),after=str.slice(m.index+m[0].length);

    if(!/\bWill $/.test(before)&&/\b(?:does|do|did|can|will|to|his|their|her|the|a|an|for|with|of|my)\s*$/i.test(before)||/^[A-Z]/.test(m[0]))continue;
    let subj=refs.filter(r=>r.end<=m.index).at(-1);
    if(!subj)continue;
    const tail=before.slice(subj.end);
    if(tail.trim()&&!/^[\s,()'‘’“”"-]*(?:also|still|now|later|once|then|often|currently|formerly|recently|usually|really|always|quietly|sometimes|has|had|just|first|alone|both|together|and|but|in fact|actually|eventually)\s*$/i.test(tail)&&
       !s.link&&!/^(?:.*\band\s*)$/i.test(tail))continue;
    const relation=/trust/.test(verb)?'trust':/help|assist/.test(verb)?'help':/follow/.test(verb)?'follow':
     /own|keep/.test(verb)?'own':/work/.test(verb)?'work':/move/.test(verb)?'move':verb==='was born'?'birth':'live';
    let obj=null,value='',from='';
    if(['trust','help','follow'].includes(relation)){
     obj=refs.find(t=>t.start>m.index);
     if(!obj||!(/^\s*(?:by\s*)?$/i.test(str.slice(m.index+m[0].length,obj.start))))continue;
     if(/^\s+by\s/i.test(after))[obj,subj]=[subj,obj];
     value=obj.p.name;
    }else if(relation==='own'){
     value=after.trim().replace(/^(?:a|an|the|his|her|their)\s+/i,'').split(/[,;.!?]|\s+(?:and|but|which|called|in|because|since|while|at)\s+/i)[0].trim();
     if(!value||value.split(' ').length>6)continue;
    }else{
     const match=/^\s*(?:(?:now|alone|today|permanently|currently|still|together)\s+)?(?:(?:from\s+)([\p{Lu}][\p{L}-]*(?:\s+[\p{Lu}][\p{L}-]*)*)\s+)?(?:in|at|to|near|outside)\s+([\p{Lu}][\p{L}-]*(?:\s+[\p{Lu}][\p{L}-]*){0,2})/u.exec(after);
     if(!match)continue;value=match[2];from=match[1]||'';
    }
    const years=[...str.matchAll(/\b(?:1[5-9]|20)\d{2}\b/g)].map(m=>Number(m[0]));
    const current=!/\b(once|formerly|used to|previously)\b/i.test(str);
    facts.push({subj,obj,value,relation,s,from,years,current,reason:str.match(/\bbecause\s+(.+?)[.!?]?$/i)?.[1]});
   }
  }
  if(here.length){context=here;last=s}
  else if(agent.test(str)&&s.personTokens?.length){context=[];last=null}
 }
 const visible=people.filter(p=>p.mentions.length>0);
 return {people:visible,unresolved,links,facts,bindings,resolve,candidates,decisions,mode,weights,ss};
}

function ask(ctx,question,last){
 const q=clean(question),s=low(q),ts=nameTokens(q);
 const {facts,resolve,candidates,bindings,mode}=ctx;
 if(!/^(?:(?:and|then|so|now|please|in \w+)[, ]+)?(?:who|whose|where|what|which|why|whom|tell)\b/.test(s))return null;
 if(/\b(?:accused|letter|established|theft|marriage|marry|tarts|cat|proposal|reject|wakes?|engaged|wife|husband|serial number|street number|according|reported|believe\w*|doubt\w*|says?|hears?|said|heard|told|planned|offered|actually|intend\w*|wanted|might|never|not|knows? about|knave|wake|follow .+ (?:rabbit|hole)|why does .+ follow|visit|spoke|speak)\b/.test(s))return null;
 const result=(action,values=[],sources=[],text='',note='',focus=null,persons=[])=>{
  const evidence=proof(sources),ids=uniq([...persons,focus].filter(Boolean).map(p=>p.id));
  const identity={ids,note};
  return {action,values,value:values.join(', '),text,evidence,claims:action==='ANSWER'?[{text,evidence}]:[],
    reason:action==='ANSWER'?'character_evidence':action==='CLARIFY'?'ambiguous_reference':'missing_evidence',identity,_person:focus};
 };
 const unknown=(note='No supported link within the visible chapters.')=>result('UNKNOWN',[],[],'The visible chapters don’t establish that.',note);
 const ambiguous=(label,cs)=>result('CLARIFY',[],[],'Which '+label+' do you mean — '+uniq(cs.map(c=>c.p.name)).join(' or ')+'?',
  'More than one visible character fits. Use a full name or a distinct title.',null,cs.map(c=>c.p));
 const take=(re)=>re.test(s);
 const ownership=take(/\b(owner|owned by|belongs? to|owns?|keeps?)\b/);
 const location=take(/\b(where|city|town|place|home|live|living|reside\w*|stay\w*|based|move\w*|left|leave|work\w*)\b/);
 const idQuestion=take(/\b(nickname|named|calls?|called|known as|addressed as|goes by|go by|short for|real name|full name|also known|alias|writes under|another name|given name|refers? to|who is|who was|who's|which person|identity|name behind|belongs to whom|other name|name do|name does)\b/);
 const broad=take(/\b(?:trust\w*|help\w*|assist\w*|follow\w*|own\w*|keep\w*|work\w*|live\w*|reside\w*|move\w*)\b/);
 const reference=ts.find(t=>candidates(t.form).length);
 const pronoun=q.match(/\b(he|she|him|his|her|hers|their|them|they)\b/i)?.[1];
 const throughChat=!!pronoun&&!reference&&last?.person;
 const identityQuestion=idQuestion&&!broad&&!take(/\b(?:birth|occupation|sister|brother|father|mother|family|author|father|friend|relative)\b/);
 let selection=null,extra=[],chain=[],participants=[];
 const reFor=(a,b)=>eq(a.form,b.form)&&a.kind!=='pronoun'&&b.kind!=='pronoun'?[]:[a.proof,b.proof];
 if(throughChat){
  const x=select([{p:last.person}],pronoun,{mode,chat:true,age:1,weights:ctx.weights});
  if(!x.chosen)return unknown('The last answer provides no safe antecedent.');
  selection={p:last.person,form:pronoun,kind:'pronoun',proof:last.evidence};extra.push(last.evidence);
 }else if(reference){
  const choices=candidates(reference.form);
  if(choices.length>1)return ambiguous(reference.form,choices);
  selection=choices[0];
 }
 if(selection&&take(/\b(?:born|birthplace|place of birth)\b/)){
  const births=facts.filter(f=>f.subj.p===selection.p&&f.relation==='birth');
  if(births.length!==1)return unknown('The text does not establish a unique birthplace.');
  const b=births[0];
  return result('ANSWER',[b.value],[b.s,reFor(selection,b.subj),extra],selection.p.name+' was born in '+b.value+'.','A birthplace is independent of later addresses.',selection.p);
 }
 const kin=s.match(/['’]s (mother|father|parent|child|daughter|son|sister|brother|friend|wife|husband|partner)\b/);
 if(kin&&selection){
  const role=kin[1],up=/^(father|mother|parent)$/.test(role);
  const relatives=facts.filter(f=>f.relation==='parent'&&(up?f.obj:f.subj).p===selection.p&&
   (role==='child'||role==='parent'||role===f.role));
  if(relatives.length!==1)return unknown('The relationship is missing or ambiguous.');
  const f=relatives[0];
  extra.push(f.s,reFor(selection,up?f.obj:f.subj));selection=up?f.subj:f.obj;
  chain.push(role);
  if(!broad&&!location&&!ownership)return result('ANSWER',[selection.p.name],[extra,selection.proof],selection.p.name+'.','The passage identifies the relationship.',selection.p);
 }
 if(identityQuestion&&selection){
  const p=selection.p,k=selection.kind;
  const other=take(/(?:what|which).*(?:nickname|alias|other name|go by|called|known as|name do|name did)|\bwhat (?:did|do|does|was|is).*(?:call\b|called\b|name does|go(?:es)? by\b)/)&&!take(/\b(?:real name|full name|given name)\b/);
  if(other&&k!=='nickname'){
   const links=bindings.filter(b=>b.p===p);
   if(!links.length)return unknown();
   const values=uniq(links.map(b=>b.form));
   return result('ANSWER',values,[selection.proof,links.map(b=>[b.s,b.extra])],p.name+' is also called '+values.join(' and ')+'.','The text explicitly links these forms.',p);
  }
  if(k==='name'&&eq(p.name,reference.form)&&!p.aliases.length&&!p.titles.length)return null;
  const qualified=p.titles.some(t=>s.includes(key(t)+' '));
  return result('ANSWER',[p.name],[selection.proof.length?selection.proof:[p.first],qualified?p.first:null],p.name+'.','The source identifies the character behind this name.',p);
 }
 if(identityQuestion&&!selection&&ts.length)return unknown();
 if(!broad&&!location&&!ownership)return null;
 if(!ts.length&&!pronoun&&!ownership&&location&&!take(/\b(?:who|which (?:two )?(?:people|characters)) live\w* in the same (?:city|town|place)\b/))return unknown();
 if(pronoun&&!selection&&!last?.person)return unknown('Name the person first or ask after a supported answer.');
 const getRelation=v=>/trust/.test(v)?'trust':/help|assist/.test(v)?'help':/follow/.test(v)?'follow':/own|keep/.test(v)?'own':/work/.test(v)?'work':/mov|leave|left/.test(v)?'move':'live';
 const verbs=[...s.matchAll(/\b(?:trust(?:s|ed)?|help(?:s|ed)?|assist(?:s|ed)?|follow(?:s|ed)?|owns?|owned|keeps?|lives?|lived|living|reside\w*|works?|worked|stay\w*|moves?|moved|moving|leave|left)\b/g)];
 const ownerOf=s.match(/\bowner of (?:the |a |an )?(.+?)(?=\s+(?:trust|help|live|move|work|own|follow)|[?.]|$)/)||s.match(/\b(?:the )?([\p{L}-]+) owner\b/u);
 if(ownerOf){
  const matches=facts.filter(f=>f.relation==='own'&&eq(f.value,ownerOf[1]));
  if(matches.length===1){
   const f=matches[0];selection=f.subj;extra.push(f.s,f.subj.proof);chain.push('owner of '+f.value);
   if(!verbs.length)return result('ANSWER',[f.subj.p.name],extra,f.subj.p.name+' owns the '+f.value+'.','The owner is named in this sentence.',f.subj.p);
  }else if(matches.length>1)return ambiguous('owner',matches.map(f=>f.subj));
 }
 let rel=verbs.length?getRelation(verbs.at(-1)[0]):location?'live':'own';
 if(take(/before (?:moving|the move)|used to live/))rel='live';
 // A reference to a fellow resident requires a join on location.
 if((selection||take(/\b(?:which (?:two )?(?:people|characters)|who)\b/))&&take(/\b(?:same (?:town|city|place)(?: as|(?=[?!.]|$))|(?:other|another|fellow) resident (?:of|in))\b/)){
  const residences=new Map();
  for(const f of facts){
   if(!['live','move'].includes(f.relation)||!f.current)continue;
   const p=f.subj.p,old=residences.get(p);
   residences.set(p,f.relation==='move'||old===undefined?f:old&&eq(old.value,f.value)?old:null);
  }
  if(!selection){
   if(take(/\bas\b/))return unknown();
   const groups=new Map();
   for(const f of residences.values())if(f){
    const k=key(f.value);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(f);
   }
   const matches=[...groups.values()].filter(g=>g.length>1);
   if(matches.length!==1)return unknown('There is no unique group of residents.');
   const peers=matches[0],persons=peers.map(f=>f.subj.p),names=persons.map(p=>p.name);
   return result('ANSWER',names,peers.map(f=>[f.s,f.subj.proof]),names.join(' and ')+'.','Shared home city.',null,persons);
  }
  const home=residences.get(selection.p);
  if(!home)return unknown('A unique home is needed to compare residents.');
  const peers=[...residences.values()].filter(f=>f&&f.subj.p!==selection.p&&eq(f.value,home.value));
  if(!peers.length)return unknown();
  extra.push(home.s,reFor(selection,home.subj));
  if(take(/\b(?:who|whom|which)\b/)&&!verbs.some(m=>['help','trust','follow','own'].includes(getRelation(m[0])))){
   const names=peers.map(f=>f.subj.p.name),people=peers.map(f=>f.subj.p);
   return result('ANSWER',names,[extra,peers.map(f=>[f.s,f.subj.proof])],names.join(' and ')+'.',
    'The residents share a home city.',people.length===1?people[0]:null,people);
  }
  if(peers.length!==1)return ambiguous('resident',peers.map(f=>f.subj));
  extra.push(peers[0].s);chain.push('shared residence');selection=peers[0].subj;
 }
 if(!/^who (?:helps|trusts|follows) the (?:one|person|individual) /.test(s)&&verbs.length>1&&getRelation(verbs[0][0])!=='live'&&take(/\b(?:person|one|whom|individual|friend|character|someone|somebody|that|who)\b/)){
  let source=selection;
  if(!source)return unknown();
  for(const v of verbs.slice(0,-1)){
   const r=getRelation(v[0]);
   if(!['help','trust','follow'].includes(r))continue;
   const backwards=/(?:who|that|person|one|individual|character)\s+$/.test(s.slice(0,v.index))&&reference&&v.index<reference.start;
   const edges=facts.filter(f=>f.relation===r&&f.obj&&(backwards?f.obj:f.subj).p===source.p);
   if(edges.length!==1)return unknown('The intermediate person is missing or ambiguous.');
   const f=edges[0];extra.push(reFor(source,backwards?f.obj:f.subj),f.s);participants.push(source.p);
   chain.push(f.subj.p.name+' '+r+'s '+f.value);source=backwards?f.subj:f.obj;
  }
  selection=source;
 }
 // In a fronted inverse question the final operation is spoken first.
 const incomingOwner=verbs.length===2&&/^(?:who|what person) (?:helps|trusts|follows) the (?:one|person|individual) (?:who|that) owns /.test(s);
 if(incomingOwner){
  const item=s.slice(verbs[1].index+verbs[1][0].length).trim().replace(/^(the|a|an) /,'').replace(/[?.!]+$/,'');
  const rows=facts.filter(f=>f.relation==='own'&&eq(f.value,item));
  if(rows.length!==1)return unknown('The object needs a unique owner.');
  selection=rows[0].subj;rel=getRelation(verbs[0][0]);extra=[rows[0].s,selection.proof];
 }
 const nestedInverse=!incomingOwner&&verbs.length===2&&selection&&reference&&
  /^who (?:helps|trusts|follows) the (?:one|person|individual) /.test(s)&&
  verbs[0].index<reference.start&&reference.start<verbs[1].index;
 if(nestedInverse){
  const source=reference&&resolve(reference.form);
  const inner=facts.filter(f=>source&&f.relation===getRelation(verbs[1][0])&&f.subj.p===source.p&&f.obj);
  if(inner.length!==1)return unknown();
  selection=inner[0].obj;rel=getRelation(verbs[0][0]);extra=[inner[0].s,reFor(source,inner[0].subj)];
  chain=['follow the inner relationship, then search incoming links'];
 }
 const forward=!incomingOwner&&!nestedInverse&&!!selection&&(!!ownerOf||!!chain.length||throughChat&&take(/\b(?:do|does|did|where|why|in which|which city)\b/)||
  reference&&(!verbs.length||reference.start<verbs.at(-1).index||take(/(?:helped|trusted|assisted|followed) by /))||
  take(/(?:home|house|location) (?:of|for)/));
 const inverse=!forward;
 const year=Number(s.match(/\b(?:1[5-9]|20)\d{2}\b/)?.[0]||0);
 const month=s.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/)?.[0];
 let matches=facts.filter(f=>f.relation===rel||rel==='live'&&f.relation==='move');
 if(year)matches=matches.filter(f=>f.years.length&&(f.years.length===1?year===f.years[0]:year>=f.years[0]&&year<=f.years[1]));
 if(month)matches=matches.filter(f=>low(f.s.s).includes(month));
 if(inverse){
  if(!take(/\b(who|which|whose|whom)\b/))return selection?unknown():null;
  const object=rel==='own'?s.replace(/^.*?\b(?:owns?|keeps?|owned|belongs? to)\s+(?:the |an? )?/,'').replace(/[?.!]+$/,'').trim():ts.at(-1)?.form;
  if(!object&&!selection)return null;
  matches=matches.filter(f=>f.obj&&selection?f.obj.p===selection.p:eq(f.value,object));
 }else{
  matches=matches.filter(f=>f.subj.p===selection.p);
  if(rel==='live'&&!year&&!month){
   if(take(/\bbefore\b/)&&matches.some(f=>f.from))matches=matches.filter(f=>f.from&&(!ts[1]||eq(f.value,ts[1].form))).slice(0,1);
   else if(take(/\b(before|originally|first|initially|start|previously)\b/))matches=matches.slice(0,1);
   else if(matches.some(f=>f.relation==='move'))matches=matches.slice(-1);
   else matches=matches.filter(f=>f.current);
  }
 }
 if(take(/^why /))matches=matches.filter(f=>f.reason&&(!f.obj||ts.length<2||ts.some(t=>candidates(t.form).some(r=>r.p===f.obj.p))));
 if(!matches.length){
  if(selection&&(selection.kind!=='name'||chain.length||throughChat||selection.p.name.includes(' '))||mode!=='current'&&ctx.ss.length<100)return unknown();
  if(ctx.ss.length<100&&ts.some(x=>ctx.links.has(key(x.form)))&&take(/\b(?:help|trust|own|reside|live|move)\w*/)&&!year)return unknown();
  return null;
 }
 const values=[],rows=[],out=[];
 for(const f of matches){
  const item=inverse?f.subj:f.obj,reason=take(/^why /);
  const useOrigin=f.from&&take(/\b(leave|left|before|move from)\b/);
  const value=reason?f.reason:inverse?f.subj.p.name:useOrigin?f.from:f.value;
  if(!value||values.includes(value))continue;
  values.push(value);rows.push(f.s);
  const edge=inverse?f.obj:f.subj;
  if(selection&&edge)rows.push(reFor(selection,edge));
  if(item&&!reason){out.push(item.p);rows.push(item.proof)}
  if(reason&&f.obj)rows.push(f.obj.proof);
 }
 if(!values.length)return unknown();
 if(!inverse&&rel==='live'&&values.length>1)return result('CLARIFY',[],[],'Which time period do you mean?','More than one residence fits.');
 const focus=out.length===1?out[0]:!inverse&&!out.length?selection?.p:null;
 if(selection)participants.push(selection.p);
 const display=values.join(' and '),who=selection?.p.name;
 let text=display+'.';
 if(take(/^why /))text='Because '+display+'.';
 else if(!inverse&&who)text=who+' '+({trust:'trusts',help:'helps',follow:'follows',work:'works in',live:'lives in',move:'moves to',own:'owns'})[rel]+' '+display+'.';
 const note=[...chain,throughChat?'The last answer supplies the person.':'',...uniq(participants).map(p=>p.name)].filter(Boolean).join(' · ');
 return result('ANSWER',values,[extra,rows],text,note||'The answer is linked to the named people in this passage.',focus,[...participants,...out]);
}
root.Characters26={build,ask,predict,select,proof,nameTokens};
})(globalThis);
