// Recursively peel the outer request; the innermost address is read first.
const qr=Object.fromEntries(Object.entries(pathCfg.patterns).map(([k,p])=>[k,new RegExp(p,"iu")]));
const compileQ=rules=>rules.map(([p,a,v])=>[new RegExp(p,"iu"),a,v]);
const nestedQ=compileQ(pathCfg.nested),outerQ=compileQ(pathCfg.outer);
function validQ(name){
  return qr.name.test(name)&&!qr.badname.test(name)&&[...name].length<=32;
}
function matchQ(rules,s){
  for(const [pattern,a,v] of rules){
    const m=pattern.exec(s);
    if(m)return [m[a].trim(),Number.isInteger(v)?pathCfg.words[m[v].toLowerCase()]:v];
  }
}
function subjectQ(s,depth){
  if(depth>6)return;
  if(validQ(s))return {start:s,fields:[]};
  const part=matchQ(nestedQ,s);
  if(part){
    const head=subjectQ(part[0],depth+1);
    if(head){head.fields.push(part[1]);return head;}
  }
}
function decomposeQ(text){
  let s=clean17(text).replace(qr.end,"").trim();
  const arrow=qr.arrow.test(s);
  if(!arrow&&(!qr.marker.test(s)||[...s.matchAll(new RegExp(qr.stem.source,"giu"))].length<2))return null;
  if([...s].length>600||qr.unsafe.test(s))return false;
  s=s.replace(qr.prefix,"");
  let plan;
  if(arrow){
    const [start,...words]=s.split(qr.arrow);
    plan={start,fields:words.map(w=>pathCfg.words[w.toLowerCase()])};
  }else{
    const outer=matchQ(outerQ,s),cleft=qr.cleft.exec(s);
    plan=outer?subjectQ(outer[0],1):cleft?subjectQ(cleft[1],0):null;
    if(!plan)return false;
    if(outer)plan.fields.push(outer[1]);
  }
  const {start,fields}=plan;
  if(!validQ(start)||fields.length<2||fields.length>6||!relations.includes(fields.at(-1))||
      fields.slice(0,-1).some(f=>relations.indexOf(f)<3))return false;
  return plan;
}

function controlQ(i,n,row,scores){
  const add=(a,b)=>a+b,ks=new Set();
  let min=0,mixed=0,intact=true;
  const signal=new Float64Array(28);
  for(let j=0;j<8;j++){
    const x=Array.from(row.slice(j*28,j*28+28));
    for(let k=0;k<28;k++)signal[k]+=x[k];
    const k=best(x),top=x[k];
    if(top<=1e-7)continue;
    min=ks.size?Math.min(min,top):top;
    ks.add(k);
    mixed=Math.max(mixed,x.reduce(add,0)-top);
    if(top<.999||mixed>=.001)intact=false;
  }
  const mass=Array.from(signal,x=>Math.min(1,Math.max(0,x))).reduce(add,0);
  let fixed=0,person=0,unknown=0,conflict=0;
  const vocabulary=values.flat();
  for(const x of scores){
    if(vocabulary.includes(x.value))fixed+=x.prob;
    else if(x.value==="Unknown")unknown+=x.prob;
    else if(x.value==="Conflict")conflict+=x.prob;
    else person+=x.prob;
  }
  const x=[i/6,n/6,fixed,person,unknown,conflict,scores[0].prob,min,mixed,Math.min(3,mass)/3];
  const [a,b,c,d]=pathCfg.weights;
  const h=a.map((r,k)=>Math.max(0,dot18(r,x)+b[k]));
  const logits=c.map((r,k)=>dot18(r,h)+d[k]),j=best(logits);
  const controlScore=1/logits.map(v=>Math.exp(v-logits[j])).reduce(add,0);
  return {decision:["continue","answer","stop"][j],controlScore,ks,intact};
}
