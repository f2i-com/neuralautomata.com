/* Frozen lexical features, seven-token context, two grounded arguments. */
(()=>{
'use strict';
const H=window.HEADS18,D=window.LNCA_DATA,dense=Reason14.unpack(H.weights);
const retract=new RegExp(H.retract,'i'),cues=new RegExp(H.cues,'i');
const values=new Map(['city','colour','job'].flatMap(f=>D.groups[f].map(v=>[v.toLowerCase(),v])));
const sigmoid=x=>1/(1+Math.exp(-x));
function logits(words) {
  const hidden=words.map(([w,slot])=>dense('word',Lab12.adaptedFeature(w,slot),true));
  const summary=new Float32Array(168);
  for(let i=0;i<words.length;i++){
    const window=new Float32Array(72*H.window.length);
    H.window.forEach((offset,j)=>{if(hidden[i+offset])window.set(hidden[i+offset],72*j);});
    const c=dense('context',window,true);
    hidden[i].forEach((v,j)=>summary[j]=Math.max(summary[j],v));
    c.forEach((v,j)=>summary[j+72]=Math.max(summary[j+72],v));
  }
  return dense('output',dense('dense',summary,true));
}
function decode(text,reg,source='S0',year=null,compare=true){
  if(!/^S[0-3]$/.test(source))throw Error('Unknown source.');
  if(year!==null&&(!Number.isInteger(year)||year<1000||year>9999))throw Error('Use a four-digit year.');
  const undo=retract.test(text),q=text.replace(retract,m=>' '.repeat(m.length));
  const people=new Map(Object.entries(reg).map(([k,v])=>[k.toLowerCase(),v]));
  const args=[],words=[]; let n=0;
  for(const m of q.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu)){
    const key=m[0].toLowerCase(),start=[...q.slice(0,m.index)].length,end=start+[...m[0]].length;
    let slot=null;
    if(people.has(key)||values.has(key)){
      const name=people.has(key);
      args.push({name,v:name?people.get(key):values.get(key),span:[start,end]});
      slot=name?'P'+Math.min(1,n++):'P2';
    }
    words.push([key,slot]);
  }
  if(!words.length||words.length>80||[...text].length>300||words.some(([w])=>[...w].length>40))
    throw Error('Enter a single short statement.');
  const z=logits(words),a=z.slice(1,8),peak=Math.max(...a),f=D.fields[a.indexOf(peak)];
  const rev=sigmoid(z[8]),edge=['trusts','helps','follows'].includes(f);
  const scores={assertion:sigmoid(z[0]),field:1/Array.from(a).reduce((s,t)=>s+Math.exp(t-peak),0),
                direction:edge?Math.max(rev,1-rev):1};
  let candidate=null,spans={person:null,value:null};
  if(f&&args.length===2){
    let [p,v]=args;
    if(edge?rev>.5:!p.name)[p,v]=[v,p];
    if(D.people.includes(p.v)&&D.groups[f].includes(v.v)&&v.v!==p.v){
      spans={person:p.span,value:undo?null:v.span};
      candidate=[undo?'RETRACT':'WRITE',source,p.v,f,undo?'Unknown':v.v];
    }
  }
  const veto=cues.test(q),semantic=!!candidate&&scores.field>=H.limits.field&&scores.direction>=H.limits.direction;
  const neural=semantic&&scores.assertion>=H.limits.assertion,approved=neural&&!veto;
  const reason=veto?'Uncertain, denied or conditional wording.':
    scores.assertion<H.limits.assertion?'The model did not find a supported assertion.':
    !candidate?'Expected two distinct arguments matching a supported field.':
    !semantic?'Uncertain field or relationship direction.':'Supported by the statement. Check the proposed action.';
  return {text,year,approved,action:approved?candidate:null,candidate,spans,confidence:Math.min(...Object.values(scores)),
          scores,reason,veto,semantic,neural,oldAction:compare?Lab12.nativeWrite(text,reg,source):null};
}
window.Writer18={decode};
})();
