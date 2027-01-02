/* Match refinement/editor.py using the original tokenizer, registry and timeline. */
(()=>{
'use strict';
const K=REPLY116.policy,dense=Reason14.unpack(REPLY116.weights);
const why=HEADS116.why,people=LNCA_DATA.people;
function decode(turns,reg,source='S0',year=null,events=[]){
  const d=Writer116.decode(turns,reg,source,year,events);
  if(turns.length<2||turns.at(-1).includes('?'))return d;
  const rows=[];
  Writer114.decode(turns,reg,source,year,events,env=>{rows.push(env);return true;});
  const {text,words,predict,active,future,names,description,turn:last}=rows.at(-1);
  let option=d.routes.at(-2).option;
  if(!option&&last===1){
    const first=turns[0],tokens=rows[0].words,values=tokens.map(w=>w.val);
    if(first.includes('?'))return d;
    const choices=[];
    for(const e of active){
      const [,,p,f,old]=e.action;
      const pair=values.flatMap((v,i)=>v!==p&&LNCA_DATA.groups[f].includes(v)?[i]:[]);
      if(pair.length!==2||values[pair[0]]===values[pair[1]]||!values.includes(old))continue;
      if(values.some((v,i)=>v&&v!==p&&!pair.includes(i)))continue;
      choices.push([e,pair]);
    }
    if(choices.length!==1)return d;
    const [[prev,pair]]=choices,[,,p,f,old]=prev.action;
    if(!names[p]||people.includes(old)&&!names[old]||future.has(p+'/'+f))return d;
    let [i,j]=pair;
    if(values[j]===old)[i,j]=[j,i];
    const span=k=>[tokens[k].start,tokens[k].end];
    option={turn:0,mode:'correction',previous:prev,initial:'REVIEW',status:'REVIEW',
      candidate:['WRITE',source,p,f,values[j]],reference:span(i),cue:null,claim:[0,[...first].length],
      spans:{person:values.includes(p)?span(values.indexOf(p)):null,value:span(j)},
      priorText:description(prev.action),subject:names[p],reason:HEADS113.why.edit,question:null};
  }
  if(!option)return d;
  const op=option.candidate;
  const other=c=>c.candidate[2]!==op[2]||c.candidate[3]!==op[3];
  const a=option.reference,b=option.spans.value;
  if(!a||!b)return d;
  const [left,right]=a[0]<b[0]?[a,b]:[b,a],letters=[...d.text];
  const middle=' '+letters.slice(left[1],right[0]).join('').toLowerCase().replace(/^[,. ]+|[,. ]+$/g,'')+' ';
  const lead=letters.slice(0,left[0]).join('').split('\n').at(-1);
  const keep=a===right&&new RegExp(K.toward,'i').test(middle)&&new RegExp(K.change,'i').test(lead)||
    a===left&&new RegExp(K.away,'i').test(middle)||d.routes[option.turn].direction?.decision==='keep';
  if(keep&&!words.some(w=>w.val)){
    d.claims=d.claims.filter(other);
    d.claims.forEach((c,i)=>c.index=i);
    d.reason=d.claims.length?'':K.keep;
    const tail=d.routes.at(-1);
    delete tail.option;delete tail.discussion;
    Object.assign(tail,{kind:'CHAT',reason:K.keep});
    return d;
  }
  if(words.some(w=>w.val))return d;
  if(d.claims.some(c=>c.mode!=='check'&&other(c)))return d;
  const {scores,raw}=predict(Writer115.mask(words,[]),{candidate:['WRITE','S0','P0','city','Hobart'],index:0},1,dense,HEADS116.replyLabels);
  const cue=k=>new RegExp(K[k]||HEADS116.rules[k],'i').test(text);
  const state=cue('quote')||cue('bare')||cue('voice')?'undecided':
    cue('veto')?'declined':cue('pause')||cue('unknown')?'undecided':
    scores.decided>=K.sure&&cue('apply')?'decided':raw==='declined'?'declined':'undecided';
  const old=option.previous.action[4];
  Object.assign(d.routes.at(-1),{kind:state==='decided'?'CORRECTION':'CHAT',reason:why[state],option,
    discussion:{from:names[old]||old,to:names[op[4]]||op[4],state,score:scores[raw],origin:option.turn,raw}});
  d.claims=d.claims.filter(c=>c.mode==='check'&&c.turn<last&&other(c));
  if(state==='decided')d.claims.push({...option,decision:true,later:last,scores,raw:raw.toUpperCase()});
  d.claims.forEach((c,i)=>c.index=i);
  d.reason=d.claims.length?'':why[state];
  return d;
}
window.Editor116={decode,resolve:Writer116.resolve};
})();
