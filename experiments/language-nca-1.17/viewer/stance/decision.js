/* Browser implementation of stance/train.py and stance/writer.py. */
(()=>{
'use strict';
const H=STANCE117,K=H.rules,Y=H.why;
const rx=Object.fromEntries(Object.entries(K).filter(([,v])=>typeof v==='string').map(([k,v])=>[k,new RegExp(v,'i')]));
const cue=(k,t)=>rx[k].test(t),release=t=>cue('topic',t)&&cue('release',t);
const W=Object.fromEntries(Object.entries(H.weights).map(([k,v])=>[k,new Float32Array(Uint8Array.from(atob(v),x=>x.charCodeAt(0)).buffer)]));
function embed(word){
  const letters=['^',...word,'$'];
  function id(chars){
    let v=7;
    for(const c of chars)v=(v*31+c.codePointAt(0))%65521;
    return 1+v%(H.slots-1);
  }
  const full=id(letters),grams=[full,full];
  for(let j=0;j<Math.min(12,letters.length-2);j++)grams.push(id(letters.slice(j,j+3)));
  const x=new Float32Array(32),table=W['embedding.weight'];
  for(const g of grams)for(let i=0;i<32;i++)x[i]+=table[32*g+i];
  return x.map(z=>z/Math.sqrt(grams.length));
}
function dense(k,row,relu=true){
  const w=W[k+'.weight'],b=W[k+'.bias'];
  return b.map((bias,i)=>{
    let sum=bias,o=i*row.length;
    for(let j=0;j<row.length;j++)sum+=w[o+j]*row[j];
    return relu?Math.max(0,sum):sum;
  });
}
function context(name,rows){
  const empty=new Float32Array(rows[0].length);
  return rows.map((row,i)=>dense(name,[...(rows[i-1]||empty),...row,...(rows[i+1]||empty)]));
}
function maximum(rows){
  const peak=rows[0].slice();
  for(const row of rows)row.forEach((v,k)=>{if(v>peak[k])peak[k]=v;});
  return peak;
}
function best(logits,labels){
  const m=Math.max(...logits);
  return [labels[logits.indexOf(m)],1/Array.from(logits,z=>Math.exp(z-m)).reduce((a,b)=>a+b,0)];
}
function classify(t){
  const words=(t.toLowerCase().match(/[\p{L}\p{N}]+/gu)||['']).slice(0,48);
  const a=context('local',words.map(embed)),b=context('wide',a);
  const z=dense('out',[...maximum(a),...maximum(b)],false);
  const [object,score]=best(z.slice(0,3),H.objects),[intent,intentScore]=best(z.slice(3),H.intents);
  return {object,score,intent,intentScore};
}
function effect(q,t){
  if(/["“”«»?]/.test(t)||cue('third',t)||cue('uncertain',t)||q.score<K.objCut||q.object==='other'||q.intent==='blocked')return 'hold';
  if(q.object==='request')return 'cancel';
  if(cue('stop',t)||q.intent==='no')return 'hold';
  return q.intent==='yes'&&q.intentScore>=K.yesCut&&cue('proceed',t)?'adopt':'ask';
}
function decode(turns,reg,source='S0',year=null,events=[]){
  const d=Final116.decode(turns,reg,source,year,events);
  const routes=d.routes,last=turns.length-1,text=turns[last],q=release(text)?classify(text):null;
  if(!q&&!turns.some(t=>cue('reject',t)))return d;
  const rows=[];
  Writer114.decode(turns,reg,source,year,events,env=>{rows.push(env);return true;});
  const {names,active,future,description}=rows[0],options=[];
  for(const {words,turn:k,start:offset,text:t} of rows){
    const ids=words.map(w=>w.val),choices=[];
    for(const prev of active){
      const [,,p,f,old]=prev.action;
      const pair=ids.flatMap((v,i)=>v!==p&&LNCA_DATA.groups[f].includes(v)?[i]:[]);
      if(pair.length!==2||ids[pair[0]]===ids[pair[1]]||!ids.includes(old))continue;
      if(ids.some((v,i)=>v&&v!==p&&!pair.includes(i)))continue;
      choices.push([prev,pair]);
    }
    if(choices.length>1)options.push(null);
    if(choices.length!==1)continue;
    const [[prev,pair]]=choices,[,s,p,f,old]=prev.action,[a,b]=pair;
    let [i,j]=pair;
    if(ids[j]===old)[i,j]=[j,i];
    const between=' '+[...t].slice(words[a].end,words[b].start).join('').replace(/^[,. ]+|[,. ]+$/g,'')+' ';
    const keep=i===b&&cue('toward',between)&&cue('switch',words[a].before)||i===a&&cue('away',between)||routes[k].direction?.decision==='keep';
    if(keep||!names[p]||LNCA_DATA.people.includes(old)&&!names[old]||future.has(p+'/'+f)){options.push(null);continue;}
    const span=l=>[offset+words[l].start,offset+words[l].end];
    options.push({turn:k,mode:'correction',previous:prev,candidate:['WRITE',s,p,f,ids[j]],
      reference:span(i),cue:null,claim:[offset,offset+[...t].length],
      spans:{person:ids.includes(p)?span(ids.indexOf(p)):null,value:span(j)},
      priorText:description(prev.action),subject:names[p]});
  }
  function stop(reason){
    d.claims=[];d.reason=Y[reason];
    Object.assign(routes[last],{kind:'CHAT',reason:d.reason});
    return d;
  }
  if(options.length>1&&options.every(o=>o&&JSON.stringify(o.candidate)===JSON.stringify(options.at(-1).candidate)))options.splice(0,options.length-1);
  if(options.length!==1||!options[0])return (q||cue('reject',text))&&options.length?stop('missing'):d;
  const c=options[0],k=c.turn,op=c.candidate,old=c.previous.action[4];
  if(q&&last>k&&(rows[last].words.some(w=>w.val)||Object.entries(K.fields).some(([f,v])=>f!==op[3]&&new RegExp(v,'i').test(text))))return stop('missing');
  const show=v=>names[v]||v;
  function attach(index,state,kind,reason,score,raw){
    Object.assign(routes[index],{kind,reason:Y[reason],discussion:{from:show(old),to:show(op[4]),origin:k,state,score,raw}});
  }
  if(cue('reject',turns[k])&&!release(turns[k])){
    attach(k,'declined','CHAT','opposed',null,'withdrawal');
    if(!q&&k!==last)return d;
  }else if(!q)return d;
  let act='opposed';
  if(q){
    act=effect(q,text);
    routes[last].withdrawal={...q,effect:act};
    attach(last,({ask:'undecided',cancel:'declined',hold:'declined',adopt:'decided'})[act],
      ['ask','adopt'].includes(act)?'CORRECTION':'CHAT',act,q.score,q.object);
  }
  const other=v=>v.candidate[2]!==op[2]||v.candidate[3]!==op[3];
  if(d.claims.some(a=>a.mode!=='check'&&other(a))&&['ask','adopt'].includes(act))return stop('missing');
  const cs=d.claims.filter(a=>other(a)&&a.turn<last);
  if(['ask','adopt'].includes(act)){
    const status=act==='ask'?'ASK':'REVIEW';
    cs.push({...c,decision:true,initial:status,status,raw:act.toUpperCase(),scores:null,
      later:last!==k?last:-1,reason:Y[act],
      question:act==='ask'?'Should I change the record so that '+description(op)+'?':null});
  }
  cs.forEach((a,i)=>a.index=i);
  d.claims=cs;d.reason=cs.length?'':Y[act];return d;
}
window.Writer117={decode,resolve:Final116.resolve,classify};
window.reviewed117=finalReview116;
})();
