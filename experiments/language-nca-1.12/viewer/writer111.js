/* The pending timeline is a list of earlier 1.10 proposals. Only the later message goes
   to the trained resolver, once for each pending address. All offsets use code points. */
(()=>{
'use strict';
const H=HEADS111,dense=Reason14.unpack(H.weights);
const invalid=new RegExp(H.invalid,'i'),newFact=new RegExp(H.newFact,'i');
const people=LNCA_DATA.people,R=H.reasons;
const shift=(span,k)=>span&&span.map(t=>t+k);
function ctx(rows,offsets,name){
  const n=rows[0].length;
  return rows.map((row,i)=>{
    const buf=new Float32Array(n*offsets.length);
    offsets.forEach((k,j)=>{if(rows[i+k])buf.set(rows[i+k],n*j);});
    return dense(name,buf,true);
  });
}
function classify(words,claim,n,offset,names){
  const op=claim.candidate,field=H.fields.indexOf(op[3]);
  const w=words.map(({key,val})=>{
    let m=1;
    if(val)m=val===op[2]?2:val===op[4]?3:4;
    else if(Object.hasOwn(H.position,key)){
      const pos=H.position[key];
      m=(pos<0?n-1:pos)===claim.index?5:6;
    }
    const x=new Float32Array(460);
    x.set(Lab12.adaptedFeature(key,val?(people.includes(val)?'P0':'P2'):null));
    x[447+m]=4;x[454+field]=3;
    return dense('word',x,true);
  });
  const a=ctx(w,H.local,'local'),b=ctx(a,H.wide,'wide'),c=ctx(b,H.far,'far');
  const t=b.map((v,i)=>dense('mark',[...v,...c[i]]));
  const pooled=new Float32Array(240);
  let start=0;
  for(const layer of [a,b,c]){
    for(const row of layer)row.forEach((x,j)=>pooled[start+j]=Math.max(pooled[start+j],x));
    start+=layer[0].length;
  }
  const z=dense('out',dense('hidden',pooled,true));
  const peak=Math.max(...z),exp=Array.from(z,x=>Math.exp(x-peak)),sum=exp.reduce((a,b)=>a+b,0);
  const scores=Object.fromEntries(H.labels.map((k,i)=>[k.toLowerCase(),exp[i]/sum]));
  const raw=H.labels[z.indexOf(peak)];
  function span(k){
    const seen=words.filter((w,i)=>/^[\p{L}\p{N}]+$/u.test(w.key)&&1/(1+Math.exp(-t[i][k]))>=H.limits.tag);
    return seen.length?[offset+seen[0].start,offset+seen.at(-1).end]:null;
  }
  const why=claim.initial==='HOLD'||raw==='BLOCK'||scores.block>=H.limits.block?'hold':
    raw==='AMBIGUOUS'?'ambiguous':claim.initial==='REVIEW'&&scores.clear>=H.limits.clear?'clear':'ask';
  const status=why==='hold'?'HOLD':why==='clear'?'REVIEW':'ASK';
  const verb={city:'lives in',job:'works as '+(op[4]==='artist'?'an':'a'),colour:'likes'}[op[3]]||op[3];
  const question=status==='ASK'?'Can you confirm that '+names[op[2]]+' '+verb+' '+(names[op[4]]||op[4])+'?':null;
  return {...claim,status,raw,scores,reason:R[why],question,cue:span(0),reference:span(1)};
}
function decode(turns,followup,reg,source='S0',year=null){
  if(!Array.isArray(turns)||turns.length<2||turns.length>12)throw Error(R.bounds);
  if(!/^S[0-3]$/.test(source))throw Error('Unknown source.');
  if(year!==null&&(!Number.isInteger(year)||year<1000||year>9999))throw Error('Use a four-digit year.');
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const lookup=new Map(Object.entries(reg).map(([k,v])=>[k.toLowerCase(),v]));
  for(const v of H.values)lookup.set(v.toLowerCase(),v);
  const messages=[...turns,followup];
  const out={turns:turns.slice(),followup,source,year,text:messages.join('\n'),claims:[],reason:''};
  let offset=0,words;
  const rows=[];
  for(const [i,text] of messages.entries()){
    words=Array.from(text.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu),m=>{
      const key=m[0].toLowerCase(),start=[...text.slice(0,m.index)].length;
      return {key,val:lookup.get(key),start,end:start+[...m[0]].length};
    });
    if(!words.length||[...text].length>180||words.length>48||words.some(w=>w.end-w.start>40))throw Error(R.bounds);
    if(invalid.test(text))out.reason=R.unsafe;
    const hits=words.filter(w=>w.val);
    if(i===turns.length){
      if(hits.length>=2&&hits.some(w=>people.includes(w.val))&&newFact.test(text))out.reason=R.new;
      break;
    }
    if(hits.length){
      if(hits.length!==2)out.reason=R.single;
      rows.push({turn:i,start:offset,text});
    }
    offset+=[...text].length+1;
  }
  if(!out.reason&&(rows.length<2||rows.length>6))out.reason=R.count;
  if(out.reason)return out;
  const claims=[];
  for(const [index,{turn,start,text}] of rows.entries()){
    const prev=Writer110.decode(text,reg,source,year,false).claims,c=prev[0];
    if(prev.length!==1||!c.candidate||c.candidate[0]!=='WRITE'){out.reason=R.single;return out;}
    claims.push({index,turn,initial:c.status,candidate:c.candidate,claim:shift(c.claim,start),
      spans:{person:shift(c.spans.person,start),value:shift(c.spans.value,start)}});
  }
  if(new Set(claims.map(c=>c.candidate.slice(1,4).join('/'))).size!==claims.length){out.reason=R.duplicate;return out;}
  out.claims=claims.map(c=>classify(words,c,claims.length,offset,names));
  return out;
}
window.Writer111={decode,resolve:Writer110.resolve};
})();
