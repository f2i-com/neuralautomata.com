/* Language NCA 1.9. Scope, field and argument order use the same frozen word vectors as Python. */
(()=>{
'use strict';
const H=window.HEADS19,D=window.LNCA_DATA,dense=Reason14.unpack(H.weights);
const retract=new RegExp(H.retract,'i'),block=new RegExp(H.veto,'i');
const scalars=new Map(H.types.flatMap((f,i)=>D.groups[f].map(v=>[v.toLowerCase(),[v,i+6]])));
function softmax(x){
  const m=Math.max(...x),e=Array.from(x,t=>Math.exp(t-m)),s=e.reduce((a,b)=>a+b,0);
  return e.map(t=>t/s);
}
function context(layer,x,offsets) {
  const width=x[0].length;
  return x.map((_,i)=>{
    const buf=new Float32Array(width*offsets.length);
    offsets.forEach((offset,j)=>{if(x[i+offset])buf.set(x[i+offset],width*j);});
    return dense(layer,buf,true);
  });
}
function logits(words,args){
  const hidden=words.map(([w,slot,mark],i)=>{
    const v=new Float32Array(456);
    v.set(Lab12.adaptedFeature(w,slot));
    const pos=mark||(!args.length||i<args[0].index?1:i>args.at(-1).index?3:2);
    v[447+pos]=3;
    return dense('word',v,true);
  });
  const a=context('local',hidden,H.local),b=context('wide',a,H.wide);
  const pooled=new Float32Array(256);
  let offset=0;
  for(const layer of [hidden,a,b]){
    for(const row of layer)row.forEach((v,j)=>pooled[offset+j]=Math.max(pooled[offset+j],v));
    offset+=layer[0].length;
  }
  return dense('out',dense('hidden',pooled,true));
}
function decode(text,reg,source='S0',year=null,compare=true){
  if(!/^S[0-3]$/.test(source))throw Error('Unknown source.');
  if(year!==null&&(!Number.isInteger(year)||year<1000||year>9999))throw Error('Use a four-digit year.');
  const undo=retract.test(text),q=text.replace(retract,m=>' '.repeat(m.length));
  const people=new Map(Object.entries(reg).map(([k,v])=>[k.toLowerCase(),v]));
  const args=[],words=[]; let n=0;
  for(const m of q.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu)){
    const key=m[0].toLowerCase(),start=[...q.slice(0,m.index)].length,end=start+[...m[0]].length;
    let slot=null,mark=0;
    if(people.has(key)||scalars.has(key)){
      const name=people.has(key);
      args.push({index:words.length,name,v:name?people.get(key):scalars.get(key)[0],span:[start,end]});
      mark=name?4+Math.min(n,1):scalars.get(key)[1];
      slot=name?'P'+Math.min(1,n++):'P2';
    }
    words.push([key,slot,mark]);
  }
  if(!words.length||words.length>80||[...text].length>300||words.some(([w])=>[...w].length>40))
    throw Error('Enter a single short statement.');
  const z=logits(words,args),ps=softmax(z.slice(0,4)),fs=softmax(z.slice(4,11));
  const best=ps.indexOf(Math.max(...ps)),kind=H.kinds[best],f=D.fields[fs.indexOf(Math.max(...fs))];
  const rev=1/(1+Math.exp(-z[11])),edge=['trusts','helps','follows'].includes(f);
  const scores=Object.fromEntries(H.kinds.map((k,j)=>[k,ps[j]]));
  Object.assign(scores,{assertion:ps[0]+ps[1],field:Math.max(...fs),direction:edge?Math.max(rev,1-rev):1});
  let candidate=null,spans={person:null,value:null};
  if(f&&args.length===2){
    let [p,v]=args;
    if(edge?rev>.5:!p.name)[p,v]=[v,p];
    if(D.people.includes(p.v)&&D.groups[f].includes(v.v)&&v.v!==p.v){
      spans={person:p.span,value:undo?null:v.span};
      candidate=[undo?'RETRACT':'WRITE',source,p.v,f,undo?'Unknown':v.v];
    }
  }
  const veto=block.test(q),semantic=!!candidate&&scores.field>=H.limits.field&&scores.direction>=H.limits.direction;
  const neural=semantic&&scores.assertion>=H.limits.assertion,approved=neural&&!veto;
  const reason=H.reasons[veto?'veto':!candidate?'unsupported':!semantic?'semantic':
    !neural?(best===3?'source':'qualified'):kind];
  return {text,year,approved,action:approved?candidate:null,candidate,spans,kind,
    confidence:Math.min(scores.assertion,scores.direction,scores.field),scores,reason,veto,semantic,neural,
    oldAction:compare?Writer18.decode(text,reg,source,year,false).action:null};
}
window.Writer19={decode};
})();
