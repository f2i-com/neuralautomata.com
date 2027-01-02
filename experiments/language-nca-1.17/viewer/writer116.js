/* Browser counterpart of writer116.py. Discussion options have no XDB authority. */
(()=>{
'use strict';
const H=HEADS116,K=H.rules,why=H.why,R=HEADS113.why,base=Writer115;
const opening=Reason14.unpack(H.open),reply=Reason14.unpack(H.reply);
const cues=Object.fromEntries(Object.entries(K).filter(([,v])=>typeof v==='string').map(([k,v])=>[k,new RegExp(v,'i')]));
function intercept(env){
  const {out,turn,start,text,route,words,active,future,names,description,predict}=env;
  const cs=out.claims,ids=words.map(w=>w.val),show=v=>names[v]||v;
  const has=(k,s=text)=>cues[k].test(s),fallback=()=>base.intercept(env);
  const blocked=()=>{Object.assign(route,{kind:'CHAT',reason:why.missing});return true};
  const net=(pair,model,labels)=>predict(base.mask(words,pair),{candidate:['WRITE','S0','P0','city','Hobart'],index:0},1,model,labels);
  function record(c,state,raw,scores){
    const old=c.previous.action[4],op=c.candidate;
    const same=a=>a.candidate[2]===op[2]&&a.candidate[3]===op[3];
    if(cs.some(a=>same(a)&&a.mode!=='check'&&!a.decision)){
      out.reason=R.repeated;return blocked();
    }
    for(let i=cs.length-1;i>=0;i--)if(same(cs[i])&&(cs[i].decision||state==='decided'))cs.splice(i,1);
    Object.assign(route,{kind:state==='decided'?'CORRECTION':'CHAT',reason:why[state],option:c,
      discussion:{from:show(old),to:show(op[4]),state,score:scores[raw],origin:c.turn,raw}});
    if(state==='decided'){
      cs.push({...c,decision:true,later:turn!==c.turn?turn:-1,scores,raw:raw.toUpperCase()});
      if(cs.length>6)out.reason=R.ambiguous;
    }
    return true;
  }
  let last=out.routes[turn-1]?.option;
  if(!last&&turn&&cs.length===1&&cs[0].turn===turn-1&&cs[0].mode==='correction'&&cs[0].status==='REVIEW'){
    if(reviewed115({...out,turns:out.turns.slice(0,turn),routes:out.routes.slice(0,turn)},env.reg).claims.length){
      last={...cs[0]};cs[0].decision=true;
    }
  }
  const quoted=has('quote',base.unquote(text)),question=text.includes('?');
  if(last&&question)return fallback();
  const seen=new Set(ids.filter(Boolean));
  const saved=last?.previous.action[4],proposed=last?.candidate[4];
  const local=last&&[...seen].every(x=>[saved,proposed,last.candidate[2]].includes(x));
  if(local&&(!seen.has(saved)||!seen.has(proposed)||has('withdraw'))){
    const {scores,raw}=net([],reply,H.replyLabels);
    const state=quoted||question||has('third')||has('bare')||has('hyp')?'undecided':
      has('refuse')||has('withdraw')||seen.has(saved)&&has('maintain')?'declined':
      has('hold')||has('unknown')?'undecided':
      seen.size?(seen.has(proposed)&&!seen.has(saved)&&has('adopt')&&!has('report')?'decided':'undecided'):
      scores.decided>=K.positive?'decided':raw==='declined'?'declined':'undecided';
    return record(last,state,raw,scores);
  }
  const hyp=has('hyp',text.replace(/\bif you please\b/gi,'')),own=text.replace(new RegExp(K.selfReport,'gi'),'');
  const report=has('report',own)||has('third',own),refuse=has('refuse');
  if(question&&!(hyp||report))return fallback();
  if(/\bretract\b/i.test(text))return fallback();
  const operands=ids.slice();
  if(report&&LNCA_DATA.people.includes(ids[0])&&has('reporter'))operands[0]=undefined;
  const options=[];
  for(const prev of active){
    const [,,p,f,v]=prev.action;
    const pair=operands.flatMap((u,i)=>u!==p&&LNCA_DATA.groups[f].includes(u)?[i]:[]);
    if(pair.length!==2||ids[pair[0]]===ids[pair[1]]||!operands.includes(v))continue;
    if(operands.some((u,i)=>u&&u!==p&&!pair.includes(i)))continue;
    options.push([prev,pair]);
  }
  if(!options.length)return has('tentative')||report&&ids.some(Boolean)||refuse&&ids.some(Boolean)?blocked():fallback();
  if(options.length!==1)return blocked();
  const [[prev,pair]]=options,[,source,p,f,old]=prev.action;
  if(!names[p]||LNCA_DATA.people.includes(old)&&!names[old]||future.has(p+'/'+f))return blocked();
  const {scores,tags,raw}=net(pair,opening,H.openLabels);
  let [i,j]=pair;
  if(ids[j]===old)[i,j]=[j,i];
  const margin=k=>tags[k][0]-tags[k][1];
  const role=1/(1+Math.exp((margin(i)-margin(j))*.5));
  let state;
  if(!(hyp||report||refuse||quoted)&&(base.unquote(text)!==text||has('selfReport')))return fallback();
  if(hyp)state='hypothetical';
  else if(refuse)state='declined';
  else if(report||quoted)state='suggestion';
  else if(question)return fallback();
  else if(has('hold'))state='undecided';
  else if(['hypothetical','suggestion'].includes(raw)&&!has('action'))state=raw;
  else if(scores.decided>=K.positive&&role>=K.role&&(has('direct')||has('action')))state='decided';
  else return fallback();
  if(state==='decided'&&has('action')){
    const before=cs.length;
    if(fallback()){
      if(cs.length>before&&cs.at(-1).status==='REVIEW'&&cs.at(-1).candidate[4]===ids[j]){
        const first=cs.pop();
        if(!reviewed115({...out,claims:[first],turns:out.turns.slice(0,turn+1),routes:out.routes.slice(0,turn+1)},env.reg).claims.length)return blocked();
      }else return true;
    }else return false;
  }
  const span=k=>[start+words[k].start,start+words[k].end];
  const c={turn,mode:'correction',previous:prev,initial:'REVIEW',status:'REVIEW',
    candidate:['WRITE',source,p,f,ids[j]],reference:span(i),cue:null,claim:[start,start+[...text].length],
    spans:{person:ids.includes(p)?span(ids.indexOf(p)):null,value:span(j)},
    priorText:description(prev.action),subject:names[p],reason:R.edit,question:null};
  return record(c,state,raw,scores);
}
window.reviewed116=(d,reg)=>{
  const ordinary=d.claims.filter(c=>!c.decision);
  if(ordinary.length===d.claims.length)return reviewed115(d,reg);
  if(ordinary.length){
    const check=reviewed115({...d,claims:ordinary},reg);
    if(check.claims.length!==ordinary.length)return {...d,reason:check.reason,claims:[]};
  }
  return d;
};
window.Writer116={
  decode:(turns,reg,source='S0',year=null,events=[])=>Writer114.decode(turns,reg,source,year,events,intercept),
  resolve:Writer114.resolve
};
})();
