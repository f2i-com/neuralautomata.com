/* Interpret a two-value correction using the same masked roles as writer115.py. */
(()=>{
'use strict';
const H=HEADS115,cut=H.cut,why=H.why,R=HEADS113.why,dense=Reason14.unpack(H.weights);
const report=new RegExp(H.report,'i'),prohibit=new RegExp(H.prohibit,'i'),direct=new RegExp(H.direct,'i');
const people=LNCA_DATA.people,alpha=/^[\p{L}\p{N}]+$/u;
function unquote(text){
  return text.replace(/(?:["“‘«]|(?<![\p{L}\p{N}_])')([\p{L}\p{N}_]+)(?:["”’»]|'(?![\p{L}\p{N}_]))/gu,'$1');
}
window.checked115=(raw,reg)=>{
  const turns=raw.turns.map((t,i)=>raw.routes[i].interpretation?.form==='quoted'?unquote(t):t);
  for(const [i,t] of turns.entries()){
    const m=/\breplace\s+(?:(?:a|an|in)\s+)?[\p{L}\p{N}_]+\s+with\s+(?:(?:a|an|in)\s+)?[\p{L}\p{N}_]+(?=\s+(?:for|as|on|in|under|please)\b)/iu.exec(t);
    if(m&&(t.match(/\breplace\b/gi)||[]).length===1&&raw.routes[i].direction)turns[i]=t.slice(0,m.index+m[0].length);
  }
  const d=checked114({...raw,turns},reg);
  return d.claims===raw.claims?raw:{...raw,reason:d.reason,claims:[]};
};
function intercept({out,turn,start,text,route,words,active,future,reg,names,description,predict}){
  const ids=words.map(w=>w.val);
  const bare=unquote(text),quoted=bare!==text||/["“”«»‘]/.test(text),mixed=text.includes('?');
  const form=quoted?'quoted':mixed?'mixed':'plain';
  const stop=(intent,reason,score=1)=>{
    Object.assign(route,{kind:intent==='question'?'QUESTION':'CHAT',reason,interpretation:{intent,form,score}});
    return true;
  };
  if(prohibit.test(text))return stop('unclear',why.blocked);
  if(new RegExp(H.attribution,"i").test(text)||/["“”«»‘]|(?<![\p{L}\p{N}_])'/u.test(bare)||
    (quoted&&report.test(text)&&!/\bI (?:said|wrote|asked)\b/i.test(text)))return stop('reported',why.reported);
  if(/\?[.!…\s]*$/.test(text))return stop('question',why.question);
  if(/\bretract\b/i.test(text))return false;
  if(!quoted&&!mixed&&/^\s*[\p{L}\p{N}_]+\s+(?:trusts|helps|follows)\s+[\p{L}\p{N}_]+[.!]?\s*$/iu.test(text))return false;
  const possible=[];
  for(const e of active){
    const [,,p,f,v]=e.action;
    const pair=ids.flatMap((u,i)=>u!==p&&LNCA_DATA.groups[f].includes(u)?[i]:[]);
    if(pair.length!==2||ids[pair[0]]===ids[pair[1]]||!ids.includes(v))continue;
    if(ids.some((u,i)=>u&&u!==p&&!pair.includes(i)))continue;
    possible.push([e,pair]);
  }
  if(!possible.length)return quoted?stop('unclear',why.ambiguous):false;
  if(possible.length!==1)return stop('unclear',why.ambiguous);
  const [[prev,pair]]=possible,[,source,p,f,old]=prev.action;
  if(!names[p]||(people.includes(old)&&!names[old]))return stop('unclear',why.ambiguous);
  if(ids.includes(p)&&!mixed&&!quoted&&!report.test(text)&&!new RegExp(H.heading,'i').test(text))return false;
  const neutral=mask(words,pair);
  const result=predict(neutral,{candidate:['WRITE','S0','P0','city','Hobart'],index:0},1,dense,H.labels);
  const {scores,tags}=result,raw=result.raw.toLowerCase(),high=scores[raw];
  if(raw==='reported')return stop('reported',why.reported,high);
  if(mixed&&(raw==='other'||!/\?\s*\S/.test(text)))return stop('question',why.question,high);
  if(!mixed&&direct.test(text)&&raw==='other')return stop('question',why.question,high);
  if(raw==='other'&&!quoted&&!mixed&&route.kind==='FACT'&&pair.some(i=>people.includes(ids[i])))return false;
  let [a,b]=pair;
  const margin=i=>tags[i][0]-tags[i][1];
  if(margin(a)>margin(b))[a,b]=[b,a];
  const score=1/(1+Math.exp((margin(a)-margin(b))*.5));
  const val=ids[b],ready=scores.edit>=cut.sure,stale=future.has(p+'/'+f);
  const decision=scores.edit+scores.tentative<cut.write||score<cut.role?'unclear':
    val===old?'keep':stale?'unclear':ready?'change':'confirm';
  const show=v=>names[v]||v;
  route.direction={from:show(ids[a]),to:show(val),saved:show(old),decision,score};
  const intent=ready?'edit':'tentative';
  if(decision==='unclear')return stop('unclear',stale?why.stale:why.unclear,high);
  if(decision==='keep')return stop(intent,why.keep,high);
  const same=c=>c.candidate[2]===p&&c.candidate[3]===f,cs=out.claims;
  if(cs.some(c=>same(c)&&c.mode!=='check')){
    out.reason=R.repeated;return stop('unclear',out.reason,high);
  }
  for(let i=cs.length-1;i>=0;i--)if(same(cs[i])&&cs[i].mode==='check')cs.splice(i,1);
  Object.assign(route,{kind:'CORRECTION',reason:'',interpretation:{intent,form,score:high}});
  const op=['WRITE',source,p,f,val],span=i=>[start+words[i].start,start+words[i].end];
  cs.push({turn,mode:'correction',previous:prev,initial:'REVIEW',status:ready?'REVIEW':'ASK',candidate:op,
    raw:result.raw,scores,reference:span(a),cue:null,claim:[start,start+[...text].length],
    spans:{person:ids.includes(p)?span(ids.indexOf(p)):null,value:span(b)},later:-1,
    priorText:description(prev.action),subject:names[p],reason:ready?R.edit:R.unsure,
    question:ready?null:'Can you confirm that '+description(op)+'?'});
  if(cs.length>6)out.reason=R.ambiguous;
  return true;
}
function mask(words,pair){
  return words.map((w,i)=>{
    if(pair.includes(i))return {key:'perth',val:'Perth'};
    if(w.val)return {key:'ada',val:'P0'};
    if('"“”‘’\u0027«»'.includes(w.key)){
      const contraction="'’".includes(w.key)&&i>0&&i<words.length-1&&words[i-1].end===w.start&&w.end===words[i+1].start&&
        alpha.test(words[i-1].key)&&alpha.test(words[i+1].key);
      if(!contraction)return {key:'"'};
    }
    return w;
  });
}
window.Writer115={mask,intercept,unquote,
  decode:(turns,reg,source='S0',year=null,events=[])=>Writer114.decode(turns,reg,source,year,events,intercept),
  resolve:Writer114.resolve
};
})();
