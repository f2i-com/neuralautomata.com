// Online multiclass linear readout with a fixed language representation.
// P is the inverse regularized feature covariance. The update needs only x and y.
(function(root){
'use strict';
const labels=['celebrate','empathise','acknowledge','close','greet'];
const relations=['lives in','trusts','follows','helps'];
const words=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const key=s=>words(s).join(' ');
const skip=new Set('a an the this that those these i we it our their my your you me am is are have has been just now today really to for of in at and so again finally there here do did on as with some very'.split(' '));
const split=128,D=512;
let ids,values;
function initialize(){
 if(ids)return;
 ids=new Map(TokenVectors.vocab.map((w,i)=>[w,i]));
 values=Int8Array.from(atob(TokenVectors.data),c=>c.charCodeAt(0));
 if(values.length!==ids.size*split)throw Error('Incomplete language vectors.');
}
function pieces(w){
 if(ids.has(w))return [ids.get(w)];
 if(w.length>36)return [];
 const parts=[];
 for(let pos=0;pos<w.length&&parts.length<5;){
  let end=w.length,id;
  for(;end>pos;end--){
   id=ids.get((pos?'##':'')+w.slice(pos,end));
   if(id!==undefined)break;
  }
  if(id===undefined)return [];
  parts.push(id);pos=end;
 }
 return parts;
}
function normalize(x,a,b,weight=1){
 let sum=0;for(let j=a;j<b;j++)sum+=x[j]*x[j];
 if(sum>0)for(let j=a;j<b;j++)x[j]*=weight/Math.sqrt(sum);
}
function hash(s){
 let h=2166136261;
 for(let k=0;k<s.length;k++)h=Math.imul(h^s.charCodeAt(k),16777619);
 return h>>>0;
}
function encode(text,lexical=false){
 initialize();
 const tokens=words(text.slice(0,1024)),v=new Float64Array(D);
 function add(s,amount){
  const h=hash(s);
  v[h%(lexical?D:split)]+=h>>>31?amount:-amount;
 }
 for(let i=0;i<tokens.length;i++){
  const w=tokens[i],importance=skip.has(w)?.18:1;
  add('w:'+w,importance);
  if(i>0)add(tokens[i-1]+' '+w,.32*importance);
  const u='^'+w+'$';
  for(let j=0;j+2<u.length;j++)add(u.slice(j,j+3),.25*importance);
  if(!lexical){
   const parts=pieces(w);
   for(const id of parts)for(let j=0;j<split;j++)
    v[split+j]+=importance*values[id*split+j]/parts.length;
  }
 }
 if(!lexical){
  normalize(v,0,split,.48);normalize(v,split,256,.88);
  // Sparse second-order features distinguish a particular combination from
  // each individual word. Position and relative order are retained.
  const terms=tokens.filter(w=>!skip.has(w)).slice(0,24);
  for(let i=0;i<terms.length;i++)for(let j=i+1;j<Math.min(i+5,terms.length);j++){
   let h=hash(terms[i]+' '+terms[j]);
   for(let channel=0;channel<12;channel++){
    h^=h<<13;h^=h>>>17;h^=h<<5;
    v[256+(h&255)]+=(h<0?1:-1)/(j-i);
   }
  }
  normalize(v,256,D,.52);
 }
 normalize(v,0,D);return v;
}
function dot(a,b,start=0){
 let r=0;for(let j=0;j<b.length;j++)r+=a[start+j]*b[j];return r;
}
function make(classes=labels.length,lambda=.025){
 const P=new Float64Array(D*D);
 for(let j=0;j<D;j++)P[j*D+j]=1/lambda;
 return {P,W:new Float64Array(D*classes),n:0,classes};
}
function output(model,x){
 const z=[];
 for(let i=0;i<model.classes;i++)z.push(dot(model.W,x,i*D));
 return z;
}
function rank(model,x){
 if(!model?.n)return {index:-1,score:0,margin:0};
 const z=output(model,x),score=Math.max(...z),index=z.indexOf(score);
 z[index]=-Infinity;
 return {index,score,margin:score-Math.max(...z)};
}
function update(model,x,target){
 if(target<0||target>=model.classes||!Number.isInteger(target)||x.length!==D)throw Error('Invalid online example.');
 const {W,P,classes}=model;
 const px=new Float64Array(D);
 for(let j=0;j<D;j++)px[j]=dot(P,x,j*D);
 const scale=1/(1+dot(px,x));
 const old=output(model,x);
 for(let i=0;i<classes;i++){
  const err=(+(i===target)-old[i])*scale;
  for(let j=0;j<D;j++)W[i*D+j]+=px[j]*err;
 }
 for(let j=0;j<D;j++){
  const step=px[j]*scale;
  for(let k=0;k<=j;k++)P[j*D+k]=P[k*D+j]=P[j*D+k]-step*px[k];
 }
 model.n++;
 return model;
}
function check(model,count,size){
 if(!count&&model===null)return;
 if(!model||model.classes!==size||model.n!==count||!(model.P instanceof Float64Array)||!(model.W instanceof Float64Array)||
    model.W.length!==size*D||model.P.length!==D*D||!model.W.every(Number.isFinite)||!model.P.every(Number.isFinite))
  throw Error('Incomplete personal weights.');
}
function signature(s){
 const t=words(s).filter(w=>!skip.has(w));
 return t.length?t:words(s);
}
function blocked(s){
 return /[?？“”"]|(?:^|\s)'[^']+'|\b(?:no|never|not|nowhere|nothing|hardly|scarcely|barely|if|unless|suppose|supposing|imagine|hypothetical|perhaps|possibly|probably|maybe|may|might|would|should|could|wish|wishful|pretend|fake|almost|without|except|neither|nor|said|says|reported|asked|wrote|writes|told|heard|mentioned|claims|quoting|quote|example|story|rumou?r|fiction|instead|but|stop|cancel|forget|remember|save|teach|ignore|delete|please|cannot|wasn['’]?t|isn['’]?t|hadn['’]?t|hasn['’]?t|haven['’]?t|can['’]?t|won['’]?t|don['’]?t|didn['’]?t|wouldn['’]?t|aren['’]?t|couldn['’]?t)\b/iu.test(s);
}
function gated(model,x,message,samples){
 const {index,score,margin}=rank(model,x);
 let similarity=0,sourceId=null,ordered=false,exact=false;
 const tokens=signature(message);
 for(const l of samples){
  const c=dot(l.x,x);
  if(c<=similarity)continue;
  similarity=c;sourceId=l.id;exact=key(message)===key(l.phrase);
  const phrase=signature(l.phrase);
  const common=[...new Set(phrase.filter(w=>tokens.includes(w)))];
  ordered=common.every((w,i)=>!i||tokens.indexOf(w)>tokens.indexOf(common[i-1]));
 }
 // A deliberately taught cue may itself contain indirect speech. Never
 // relax the veto for a new string, a question, or a quotation.
 const restricted=/[?？“”"]/.test(message)||(!exact&&blocked(message));
 const allowed=index>=0&&!restricted&&ordered&&similarity>=.56&&score>=.34&&margin>=.18;
 return {raw:labels[index]||null,primary:allowed?labels[index]:null,similarity,score,margin,sourceId:allowed?sourceId:null};
}
function active(rows,property='phrase'){
 const m=new Map();
 for(const r of rows){const k=key(r[property]);m.delete(k);m.set(k,r)}
 return [...m.values()];
}
function samples(rows){
 return rows.map(r=>({id:r.id,phrase:r.phrase,x:encode(r.phrase),y:labels.indexOf(r.primary)}));
}
function empty(){
 return {social:null,language:null,stats:{version:1,updates:0,active:0,norm:0,change:0,retained:0,tested:0,correct:0,skills:0}};
}
function refresh(data,previous){
 const a=data.adaptive,rows=active(data.lessons),skills=active(data.patterns,'cue');
 const old=previous.social,oldSkill=previous.language;
 let changed=false,sum=0,diff=0;
 const examples=samples(rows),cues=skills.map(l=>({id:l.id,x:encode(l.cue),y:relations.indexOf(l.relation)}));
 function sync(name,list,prior,n){
  const samePrefix=list.length>=prior.length&&prior.every((id,i)=>list[i].id===id);
  const old=a[name]?.W?.slice();
  if(!samePrefix||prior.length!==list.length){
   changed=true;
   if(!samePrefix)a[name]=null;
   for(let j=samePrefix?prior.length:0;j<list.length;j++){
    a[name]??=make(n);update(a[name],list[j].x,list[j].y);
   }
  }
  const cur=a[name]?.W;
  for(let i=0;i<(cur?.length||old?.length||0);i++){
   const w=cur?.[i]||0;sum+=w*w;diff+=(w-(old?.[i]||0))**2;
  }
 }
 sync('social',examples,old,labels.length);
 sync('language',cues,oldSkill,relations.length);
 if(!changed)return;
 let tested=0,retained=0,correct=0;
 for(const [head,items,prior] of [[a.social,examples,old],[a.language,cues,oldSkill]]){
  const existing=new Set(prior);
  for(const {id,x,y} of items){
   const hit=rank(head,x).index===y;
   correct+=+hit;
   if(existing.has(id)){tested++;retained+=+hit}
  }
 }
 a.stats={version:1,updates:a.stats.updates+1,active:examples.length+cues.length,skills:cues.length,
  norm:Math.sqrt(sum),change:Math.sqrt(diff),tested,retained,correct};
}
function state(data){
 return {social:active(data.lessons).map(r=>r.id),language:active(data.patterns,'cue').map(r=>r.id)};
}
function verify(data){
 const s=state(data),a=data.adaptive;
 check(a.social,s.social.length,labels.length);check(a.language,s.language.length,relations.length);
 if(a.stats.active!==s.social.length+s.language.length||a.stats.version!==1)throw Error('Unrecognized adapter state.');
}
root.Continual={encode,make,rank,update,dot,active,samples,labels,relations,blocked,key,gated,empty,state,refresh,verify,D};
})(globalThis);
