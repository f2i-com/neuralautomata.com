/* Focus the same network on each ordered pair. Inference never mutates memory. */
(()=>{
'use strict';
const H=HEADS110,D=LNCA_DATA,dense=Reason14.unpack(H.weights);
const scalars=new Map(H.types.flatMap((f,i)=>D.groups[f].map(v=>[v.toLowerCase(),[v,i+3]])));
const retract=new RegExp(H.retract,'i'),unsafe=new RegExp(H.unsafe,'i');
const sigmoid=x=>1/(1+Math.exp(-x));
function softmax(x){
  const peak=Math.max(...x),ex=Array.from(x,v=>Math.exp(v-peak)),sum=ex.reduce((a,b)=>a+b,0);
  return ex.map(v=>v/sum);
}
function ctx(rows,offsets,name){
  const n=rows[0].length;
  return rows.map((row,i)=>{
    const buf=new Float32Array(n*offsets.length);
    offsets.forEach((k,j)=>{if(rows[i+k])buf.set(rows[i+k],n*j);});
    return dense(name,buf,true);
  });
}
function classify(words,args,focus){
  const start=args[focus*2].index,end=args[focus*2+1].index;
  const roles=words.map((_,j)=>j<start?1:j<end?2:3);
  args.forEach(({index,typ},k)=>roles[index]=3+(typ===1?1+k%2:typ)+(Math.floor(k/2)!==focus?5:0));
  let split=-1;
  if(args.length===4){
    let score=-1;
    split=args[2].index;
    for(let j=args[1].index+1;j<args[2].index;j++){
      const v=Object.hasOwn(H.cuts,words[j].key)?H.cuts[words[j].key]:0;
      if(v>score){score=v;split=j;}
    }
  }
  const w=words.map(({key,slot},i)=>{
    const x=new Float32Array(466);
    x.set(Lab12.adaptedFeature(key,slot));
    const zone=args.length===2?14:15+focus*2+Number(i>=split);
    x[447+roles[i]]=3;x[447+zone]=3;
    return dense('word',x,true);
  });
  const a=ctx(w,H.local,'local'),b=ctx(a,H.wide,'wide'),c=ctx(b,H.far,'far');
  const tags=b.map((v,i)=>dense('tag',[...v,...c[i]]));
  const pooled=new Float32Array(264);
  let offset=0;
  for(const rows of [a,b,c]){
    for(const row of rows)row.forEach((v,j)=>pooled[offset+j]=Math.max(pooled[offset+j],v));
    offset+=rows[0].length;
  }
  return [dense('out',dense('hidden',pooled,true)),tags];
}
function one(words,args,index,source,names,undo){
  const [z,t]=classify(words,args,index);
  const probs=softmax(z.slice(0,3)),fs=softmax(z.slice(3,10)),rev=sigmoid(z[10]);
  const f=D.fields[fs.indexOf(Math.max(...fs))],edge=['trusts','helps','follows'].includes(f);
  const scores={review:probs[0],ask:probs[1],hold:probs[2],field:Math.max(...fs),direction:edge?Math.max(rev,1-rev):1};
  let [a,b]=args.slice(index*2,index*2+2);
  if(edge?rev>.5:a.typ!==1)[a,b]=[b,a];
  let candidate=null,spans={person:null,value:null};
  if(f&&D.people.includes(a.v)&&D.groups[f].includes(b.v)&&a.v!==b.v){
    candidate=[undo?'RETRACT':'WRITE',source,a.v,f,undo?'Unknown':b.v];
    spans={person:a.span,value:undo?null:b.span};
  }
  const claim_tokens=[],cue_tokens=[];
  t.forEach(([x,y],i)=>{
    if(sigmoid(x)>=.5)claim_tokens.push(i);
    if(sigmoid(y)>=H.limits.cue&&/^[\p{L}\p{N}]+$/u.test(words[i].key))cue_tokens.push(i);
  });
  const span=ids=>ids.length?[words[ids[0]].span[0],words[ids.at(-1)].span[1]]:null;
  const raw=H.policy[probs.indexOf(Math.max(...probs))];
  const key=!candidate?'missing':scores.field<H.limits.field||scores.direction<H.limits.direction?'weak':
    scores.hold>=H.limits.hold||raw==='HOLD'?'denied':
    scores.review>=H.limits.review&&!cue_tokens.length?'review':undo?'undo':'ask';
  const status=key==='review'?'REVIEW':key==='ask'?'ASK':'HOLD';
  const verb={city:'lives in',colour:'likes',job:'works as '+(b.v==='artist'?'an':'a')}[f]||f;
  const question=status==='ASK'?'Can you confirm that '+names[a.v]+' '+verb+' '+(names[b.v]||b.v)+'?':null;
  return {index,status,raw,candidate,spans,claim:span(claim_tokens),cue:span(cue_tokens),
          cue_tokens,claim_tokens,scores,reason:H.reasons[key],question};
}
function decode(text,reg,source='S0',year=null,compare=true){
  if(!/^S[0-3]$/.test(source))throw Error('Unknown source.');
  if(year!==null&&(!Number.isInteger(year)||year<1000||year>9999))throw Error('Use a four-digit year.');
  const undo=retract.test(text),q=text.replace(retract,m=>' '.repeat(m.length));
  const people=new Map(Object.entries(reg).map(([k,v])=>[k.toLowerCase(),v]));
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const args=[],words=[];
  for(const m of q.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu)){
    const key=m[0].toLowerCase(),start=[...q.slice(0,m.index)].length,span=[start,start+[...m[0]].length];
    let slot=null;
    if(people.has(key)||scalars.has(key)){
      const name=people.has(key),[v,typ]=name?[people.get(key),1]:scalars.get(key);
      args.push({index:words.length,v,typ,span});
      slot=name?'P0':'P2';
    }
    words.push({key,span,slot});
  }
  if(!words.length||words.length>80||[...text].length>300||words.some(w=>[...w.key].length>40))
    throw Error(H.reasons.bounds);
  let reason=[2,4].includes(args.length)?'':H.reasons.empty;
  if(unsafe.test(q)||(undo&&args.length>2))reason=H.reasons.unsafe;
  const claims=reason?[]:Array.from({length:args.length/2},(_,i)=>one(words,args,i,source,names,undo));
  if(claims.length===2&&claims.every(c=>c.candidate)&&
      [1,2,3].every(k=>claims[0].candidate[k]===claims[1].candidate[k])){
    for(const c of claims)Object.assign(c,{status:'HOLD',reason:H.reasons.pair,question:null});
  }
  return {text,source,year,reason,claims,oldAction:compare?Writer19.decode(text,reg,source,year,false).action:null};
}
function resolve(report,replies=[]){
  if(replies.length>report.claims.length)throw Error('Too many replies.');
  return report.claims.map((c,j)=>{
    const r=replies[j];
    if(c.status==='ASK'&&!['yes','no','unsure'].includes(r))throw Error('Answer each clarification first.');
    if(c.status!=='ASK'&&r!=null)throw Error('Unexpected reply.');
    const approved=c.status==='REVIEW'||c.status==='ASK'&&r==='yes';
    const text=report.text+(c.status==='ASK'&&approved?'\n'+c.question+' Yes.':'');
    return {action:approved?c.candidate:null,spans:c.spans,approved,text,year:report.year};
  });
}
window.Writer110={decode,resolve};
})();
