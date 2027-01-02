/* Classify each new turn, then link a qualification to earlier proposals only.
   All offsets use Unicode code points. No calls to storage are made here. */
(()=>{
'use strict';
const H=HEADS112,router=Reason14.unpack(H.route),binder=Reason14.unpack(H.bind);
const people=LNCA_DATA.people,R=H.reasons;
const shift=(span,k)=>span&&span.map(t=>t+k);
function ctx(dense,rows,offsets,name){
  const n=rows[0].length;
  return rows.map((row,i)=>{
    const buf=new Float32Array(n*offsets.length);
    offsets.forEach((k,j)=>{if(rows[i+k])buf.set(rows[i+k],n*j);});
    return dense(name,buf,true);
  });
}
function predict(words,claim,n,offset,names,later){
  const dense=claim?binder:router,labels=claim?H.labels:H.roles;
  const op=claim?.candidate,field=claim?H.fields.indexOf(op[3]):0;
  const w=words.map(({key,val})=>{
    let m=1;
    if(claim&&val)m=val===op[2]?2:val===op[4]?3:4;
    else if(claim&&Object.hasOwn(H.position,key)){
      const pos=H.position[key];
      m=(pos<0?n-1:pos)===claim.index?5:6;
    }
    const x=new Float32Array(460);
    x.set(Lab12.adaptedFeature(key,val?(people.includes(val)?'P0':'P2'):null));
    x[447+m]=4;x[454+field]=3;
    return dense('word',x,true);
  });
  const a=ctx(dense,w,H.local,'local'),b=ctx(dense,a,H.wide,'wide'),c=ctx(dense,b,H.far,'far');
  const pooled=new Float32Array(240);
  let start=0;
  for(const layer of [a,b,c]){
    for(const row of layer)row.forEach((x,j)=>pooled[start+j]=Math.max(pooled[start+j],x));
    start+=layer[0].length;
  }
  const z=dense('out',dense('hidden',pooled,true));
  const peak=Math.max(...z),exp=Array.from(z,x=>Math.exp(x-peak)),sum=exp.reduce((a,b)=>a+b,0);
  const scores=Object.fromEntries(labels.map((k,i)=>[k.toLowerCase(),exp[i]/sum]));
  const raw=labels[z.indexOf(peak)];
  if(!claim)return {kind:words.some(w=>w.key==='?')?'QUESTION':raw,raw,scores,reason:''};
  const tags=b.map((v,i)=>dense('mark',[...v,...c[i]]));
  function span(k){
    const seen=words.filter((w,i)=>/^[\p{L}\p{N}]+$/u.test(w.key)&&1/(1+Math.exp(-tags[i][k]))>=H.limits.tag);
    return seen.length?[offset+seen[0].start,offset+seen.at(-1).end]:null;
  }
  const why=raw==='BLOCK'||scores.block>=H.limits.block?'hold':
    raw==='AMBIGUOUS'?'ambiguous':scores.clear>=H.limits.clear?'clear':'ask';
  if(claim.status==='HOLD'||(claim.status==='ASK'&&why==='clear'))return claim;
  const status=why==='hold'?'HOLD':why==='clear'?'REVIEW':'ASK';
  const verb={city:'lives in',job:'works as '+(op[4]==='artist'?'an':'a'),colour:'likes'}[op[3]]||op[3];
  const question=status==='ASK'?'Can you confirm that '+names[op[2]]+' '+verb+' '+(names[op[4]]||op[4])+'?':null;
  return {...claim,status,raw,scores,reason:HEADS111.reasons[why],question,cue:span(0),reference:span(1),later};
}
function decode(turns,reg,source='S0',year=null){
  if(!Array.isArray(turns)||turns.length<1||turns.length>12)throw Error(R.bounds);
  if(!/^S[0-3]$/.test(source))throw Error('Unknown source.');
  if(year!==null&&(!Number.isInteger(year)||year<1000||year>9999))throw Error('Use a four-digit year.');
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const lookup=new Map(Object.entries(reg).map(([k,v])=>[k.toLowerCase(),v]));
  for(const v of H.values)lookup.set(v.toLowerCase(),v);
  const out={turns:turns.slice(),source,year,text:turns.join('\n'),claims:[],routes:[],reason:''};
  let offset=0;
  for(const [turn,text] of turns.entries()){
    const words=Array.from(text.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu),m=>{
      const key=m[0].toLowerCase(),start=[...text.slice(0,m.index)].length;
      return {key,val:lookup.get(key),start,end:start+[...m[0]].length};
    });
    if(!words.length||/[\r\n]/u.test(text)||[...text].length>180||words.length>48||words.some(w=>w.end-w.start>40))throw Error(R.bounds);
    const start=offset;offset+=[...text].length+1;
    const route=predict(words,null);
    out.routes.push(route);
    if(out.reason)continue;
    if(route.kind==='FACT'){
      const prev=Writer110.decode(text,reg,source,year,false).claims,c=prev[0];
      if(prev.length!==1||!c.candidate||c.candidate[0]!=='WRITE'){route.reason=R.single;continue;}
      if(out.claims.length>=6){out.reason=R.size;continue;}
      if(out.claims.some(a=>[1,2,3].every(k=>a.candidate[k]===c.candidate[k]))){out.reason=R.repeated;continue;}
      out.claims.push({index:out.claims.length,turn,initial:c.status,candidate:c.candidate,claim:shift(c.claim,start),
        spans:{person:shift(c.spans.person,start),value:shift(c.spans.value,start)},
        status:c.status,question:c.question,raw:{REVIEW:'CLEAR',ASK:'DOUBT',HOLD:'BLOCK'}[c.status],
        scores:null,cue:null,reference:null,later:-1,reason:c.reason});
    }else if(route.kind==='FOLLOWUP'){
      if(!out.claims.length)route.reason=R.orphan;
      out.claims=out.claims.map(c=>predict(words,c,out.claims.length,start,names,turn));
    }
  }
  if(out.reason)out.claims=[];
  else if(!out.claims.length)out.reason=R.empty;
  return out;
}
window.Writer112={decode,resolve:Writer110.resolve};
})();
