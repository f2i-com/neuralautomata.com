/* Independent post-study check on the location of a purported uncertain detail. */
(()=>{
'use strict';
const H=window.DETAIL19,dense=Reason14.unpack(H.weights);
const retract=new RegExp(HEADS19.retract,'i');
const values=new Set(HEADS19.types.flatMap(f=>LNCA_DATA.groups[f].map(v=>v.toLowerCase())));
function layer(x,offsets,name) {
  const n=x[0].length;
  return x.map((_,i)=>{
    const buf=new Float32Array(n*offsets.length);
    offsets.forEach((j,k)=>{if(x[i+j])buf.set(x[i+j],n*k);});
    return dense(name,buf,true);
  });
}
function check(d,reg){
  if(!d.approved||d.kind!=='aside')return {required:false,found:false,span:null,score:0,allow:d.approved};
  const q=d.text.replace(retract,m=>' '.repeat(m.length));
  const names=new Set(Object.keys(reg).map(k=>k.toLowerCase()));
  let seen=0;
  const tokens=Array.from(q.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu),m=>{
    const key=m[0].toLowerCase(),start=[...q.slice(0,m.index)].length;
    const slot=names.has(key)?'P'+Math.min(seen++,1):values.has(key)?'P2':null;
    return {key,slot,start,end:start+[...m[0]].length};
  });
  const w=tokens.map(t=>dense('word',Lab12.adaptedFeature(t.key,t.slot),true));
  const h=layer(layer(w,H.window,'local'),H.distant,'context');
  const p=h.map((v,j)=>tokens[j].slot||!/^[\p{L}\p{N}]+$/u.test(tokens[j].key)?0:1/(1+Math.exp(-dense('score',v)[0])));
  const score=Math.max(...p),found=score>=H.limit;
  let span=null;
  if(found){
    let lo=p.indexOf(score),hi=lo;
    while(lo>0&&p[lo-1]>=H.limit)lo--;
    while(hi+1<p.length&&p[hi+1]>=H.limit)hi++;
    span=[tokens[lo].start,tokens[hi].end];
  }
  return {required:true,found,span,score,allow:found};
}
window.Detail19={check};
})();
