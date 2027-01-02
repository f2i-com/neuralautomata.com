// Learned paraphrase matching is an opt-in suggestion for social replies only.
(function(root){
'use strict';
const {simple,features,guard,predict}=ChatPair;
const limit=12,margin=.09,cutoff=PairWeights.cutoffs.head;
const blank=()=>({score:0,cosine:0,dice:0});
const tooLong='Use a shorter phrase (at most 62 word pieces).';
function compare(lesson,text,encode=ChatContext.encode){
 const a=encode(lesson),b=encode(text);
 if(!a||!b)return {...blank(),veto:tooLong};
 const f=features(lesson,text,a,b);
 return {score:predict(f,PairWeights),cosine:f[0],dice:f[1],veto:guard(lesson,text)};
}
function memo(){
 const cache=new Map();
 return {clear:()=>cache.clear(),encode(s){
  if(cache.has(s))return cache.get(s);
  if(cache.size>=80)cache.delete(cache.keys().next().value);
  const x=ChatContext.encode(s);cache.set(s,x);return x;
 }};
}
function decide(lesson,text,encode){
 const original=compare(lesson.phrase,text,encode),examples=lesson.meanings||[];
 const result={id:lesson.id,...original,cutoff,match:false,reason:original.veto,mode:'semantic'};
 if(original.veto)return result;
 let positive=original.score,negative=0,anchor=null;
 for(const row of examples){
  if(simple(row.text)===simple(text)){
   return {...result,match:row.same,mode:'reviewed meaning',reason:row.same?null:'Previously marked different',score:row.same?1:0,review:row.id};
  }
  const s=compare(row.text,text,encode);
  if(row.same){
   if(!s.veto&&s.score>positive){positive=s.score;anchor=row.id}
  }else negative=Math.max(negative,s.score);
 }
 // Duplicate-safe nearest-example adaptation. A negative neighbour may
 // withhold a suggestion. It cannot produce another action.
 const conflict=negative>=cutoff&&positive-negative<margin;
 const match=positive>=cutoff&&!conflict;
 return {...result,score:positive,negative,match,review:anchor,mode:anchor?'taught paraphrase':'semantic',
  reason:conflict?'Similar to a rejected example':match?null:'Insufficient support'};
}
function select(lessons,message,base,encode=ChatContext.encode){
 if(!lessons.length||message.length>240)return base;
 const active=Continual.active(lessons);
 const exact=active.some(l=>Continual.key(l.phrase)===Continual.key(message));
 if(exact)return base;
 const byId=active.find(l=>l.id===base.sourceId);
 if(base.primary&&byId&&!byId.meanings?.length&&!guard(byId.phrase,message))return base;
 const activeList=active.slice(-limit);
 if(byId&&!activeList.includes(byId))activeList.unshift(byId);
 const local=new Map();
 const once=t=>{if(!local.has(t))local.set(t,encode(t));return local.get(t)};
 const ranked=activeList.map(l=>{
  const r=decide(l,message,once);
  if(l===byId&&base.primary&&!r.veto&&!r.negative&&r.mode!=='reviewed meaning'){
   return {...r,score:1,match:true,reason:null,mode:base.method||'wording'};
  }
  return r;
 }).sort((x,y)=>Number(y.match)-Number(x.match)||y.score-x.score);
 const [top,next]=ranked;
 const gap=top.score-(next?.score||0);
 const ambiguous=next?.match&&gap<margin;
 const veto=ambiguous?'Multiple lessons fit':top.reason;
 const chosen=!veto&&top.match?activeList.find(l=>l.id===top.id):null;
 return {...base,primary:chosen?.primary||null,sourceId:chosen?.id||null,score:top.score,margin:gap,
  beforeMeaning:base.primary,method:chosen?top.mode:'none',veto,reason:veto||top.mode,
  meaning:{alternatives:ranked.slice(0,2),margin,cutoff,checked:ranked.length,active:active.length}};
}
root.ChatMeaning={compare,decide,memo,select,limit,margin,cutoff};
})(globalThis);
