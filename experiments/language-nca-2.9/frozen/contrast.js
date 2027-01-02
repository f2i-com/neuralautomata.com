// Only an approved social response can be proposed. Names, middle words and
// clause order matter. The trained encoder is a scored alternative, not a grant.
(function(root){
'use strict';
const {active,blocked,key,encode,dot}=Continual;
const substitutions=new Map(Object.entries({
 sings:'sing',sang:'sing',sung:'sing',broke:'break',broken:'break',went:'go',gone:'go',goes:'go',
 took:'take',taken:'take',gave:'give',given:'give',began:'begin',begun:'begin',ran:'run',
 won:'win',lost:'lose',found:'find',came:'come',made:'make',rose:'rise',risen:'rise',
 wrote:'write',written:'write',woke:'wake',woken:'wake',left:'leave',felt:'feel',seen:'see',
 over:'end',ended:'end',finished:'finish',returning:'return',returns:'return',spoke:'speak',
 tried:'try',sent:'send',met:'meet',got:'get',gotten:'get',bought:'buy',built:'build',
 caught:'catch',held:'hold',paid:'pay',led:'lead',grew:'grow',grown:'grow',brought:'bring'
}));
const ignore=new Set('a an the this these that those am has have is are was were been did now just finally really today already here again very little bit'.split(' '));
function lemma(w){
 if(substitutions.has(w))w=substitutions.get(w);
 else if(w.length>=5&&/ies$/.test(w))w=w.slice(0,-3)+'y';
 else if(w.length>=5&&/(?:ed|ing)$/.test(w))w=w.replace(/(?:ed|ing)$/,'').replace(/([bpntg])\1$/,'$1');
 else if(w.length>=5&&/(?:ches|shes|xes|sses|zes)$/.test(w))w=w.slice(0,-2);
 else if(w.length>=4&&/[^siu]s$/.test(w))w=w.slice(0,-1);
 return w.length>3&&/[^aeiou]e$/.test(w)?w.slice(0,-1):w;
}
const tokens=s=>key(s.replace(/\bat last\b/gi,' ').replace(/\b(i|we|they|you)['’](?:ve|m|re)\b/gi,'$1').replace(/\b(it|that|who)['’]s\b/gi,'$1')).split(' ').filter(Boolean);
const explicit=/[?？“”"‘]|(?:^|\s)'[^']+'/u;
const uncertain=/\b(?:according to|apparently|allegedly|reportedly|looks? like|i wish|i hope|i doubt|she|her|he|him|his|they|their|you|yours?|your|someone|friend|neighbou?r|tomorrow|will|intend|plans?|planning|stopped?|no longer|used to|supposedly|rumou?red|almost|tries|tried|unsure|pretending|dreamt|dreamed)\b/i;
function words(s){
 const raw=tokens(s);
 const filtered=raw.filter(t=>!ignore.has(t)).map(lemma);
 return filtered.length?filtered:raw;
}
function restricted(s){return blocked(s)||explicit.test(s)||uncertain.test(s)||/\b\w+['’](?:d|ll|t)\b/iu.test(s)}
function similarity(a,b){
 let same=0;
 const available=new Set(a),target=new Set(b);
 for(const t of target)if(available.has(t))same++;
 return 2*same/(available.size+target.size||1);
}
// No phrase is reachable from the cache after its row is discarded.
const memo=new WeakMap();
function describe(row){
 const old=memo.get(row);
 if(old&&old.phrase===row.phrase)return old;
 const sequence=words(row.phrase),d={phrase:row.phrase,id:key(row.phrase),sequence,ordered:sequence.join(' '),bag:new Set(sequence)};
 memo.set(row,d);return d;
}
function filter(lessons,message,adapter){
 if(!lessons.length)return adapter;
 const list=new Map(),k=key(message),cue=words(message),candidates=[];
 for(const row of lessons)list.set(describe(row).id,row);
 const asText=cue.join(' '),withoutOwner=['my','our'].includes(cue[0])&&cue.length>=3?cue.slice(1).join(' '):null;
 const target=new Set(cue);
 let conflict=false,match=null;
 for(const row of list.values()){
  const d=describe(row),exact=d.id===k;
  const compatible=exact||d.ordered===asText||d.ordered===withoutOwner;
  let common=0;
  for(const w of target)if(d.bag.has(w))common++;
  const item={id:row.id,primary:row.primary,similarity:2*common/(d.bag.size+target.size||1),compatible,exact};
  if(compatible&&(!match||!match.exact)){
   if(!exact&&match&&match.primary!==item.primary)conflict=true;
   match=item;
  }
  candidates.push(item);
 }
 candidates.sort((a,b)=>+b.exact-+a.exact||+b.compatible-+a.compatible||b.similarity-a.similarity);
 const [a,b]=candidates;
 const veto=explicit.test(message)?'question or quotation':
   !match?.exact&&restricted(message)?'speaker, scope or polarity':
   !match?'different participants, event or word order':
   !match.exact&&conflict?'competing lessons':
   match.exact&&adapter.primary!==match.primary?'exact wording requires history recovery':null;
 const method=veto?'none':match.primary===adapter.primary&&adapter.sourceId===match.id?'weights':'wording';
 return {...adapter,primary:veto?null:match.primary,sourceId:veto?null:match.id,
   beforeWording:adapter.primary,method,veto,reason:veto||(method==='weights'?'supported by approved wording':'matched inflection'),
   candidates:candidates.slice(0,2),candidateMargin:a.similarity-(b?.similarity||0),candidateMetric:'ordered match, then token Dice'};
}
// Experimental Siamese encoder. Anchors use the exact 2.7 frozen token vectors.
// Full text, both word-order endpoints and scope survive as distinct channels.
function features(s){
 const terms=words(s),v=[];
 for(const part of [s,terms[0]||s,terms.slice(1,-1).join(' ')||s,terms.at(-1)||s]){
  const z=encode(part).slice(128,256);let n=Math.sqrt(dot(z,z))||1;
  for(const x of z)v.push(x/n);
 }
 const signals=[restricted(s),blocked(s),explicit.test(s),/\b(?:not|never|no|without)\b|n['’]t/i.test(s),
 /\b(?:i|my|our|we)\b/i.test(s),/\b(?:they|their|he|she|his|her|you|your)\b/i.test(s),
 /\b(?:if|might|would|maybe|could|may|will)\b/i.test(s),/\b(?:told|said|says|reported|according)\b/i.test(s)];
 return v.concat(signals.map(b=>+b));
}
function project(x,model){
 const v=[];
 for(let i=0;i<model.bias.length;i++)v.push(Math.tanh(dot(model.weight,x,i*x.length)+model.bias[i]));
 const d=Math.sqrt(dot(v,v))||1;
 return v.map(t=>t/d);
}
function scope(a,b){
 if(key(a)===key(b))return !explicit.test(b);
 if(restricted(b)||restricted(a))return false;
 const t=words(a),s=words(b);
 const common=[...new Set(t.filter(w=>s.includes(w)))];
 if(common.some((x,i)=>i&&s.indexOf(x)<s.indexOf(common[i-1])))return false;
 const names=t=>t.split(/\s+/).slice(1).filter(w=>/^\p{Lu}/u.test(w)&&w!=='I').map(key);
 return names(a).join(' ')===names(b).join(' ');
}
function infer(lessons,message,model=root.ContrastWeights){
 if(!model||!lessons.length)return null;
 const v=project(features(message),model);
 const matches=active(lessons).map(l=>({id:l.id,primary:l.primary,similarity:dot(v,project(features(l.phrase),model)),allowed:scope(l.phrase,message)})).sort((a,b)=>b.similarity-a.similarity);
 const best=matches[0],margin=best.similarity-(matches.find(l=>l.primary!==best.primary)?.similarity??-1);
 return {candidates:matches.slice(0,2),margin,primary:best.similarity>=model.cutoff&&margin>=model.margin&&best.allowed?best.primary:null};
}
root.ChatContrast={filter,words,features,similarity,scope,project,infer};
})(globalThis);
