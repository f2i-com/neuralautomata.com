/* Language NCA 1.2, based on the frozen 1.0 reader. One CPU-only FP32 decoder for both stores. */
(()=>{
'use strict';
const D=window.LNCA_DATA, V=D.words, I=Object.fromEntries(V.map((w,i)=>[w,i]));
let W={}, zeros=n=>new Float32Array(n), range=n=>Array.from({length:n},(_,i)=>i);
for(const [k,b] of Object.entries(D.weights)){
  const s=atob(b), a=new Uint8Array(s.length);
  for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);
  W[k]=new Float32Array(a.buffer);
}
const encoder=new TextEncoder(), byteMap=[], inverse={}, ranks=new Map(), tokens=[];
let offset=0;
for(let i=0;i<256;i++){
  const ch=String.fromCharCode(i>=33&&i<=126||i>=161&&i<=172||i>=174?i:256+offset++);
  byteMap.push(ch);inverse[ch]=i;
}
D.merges.forEach(([a,b],i)=>ranks.set(a+'\0'+b,i));
for(const [s,id] of Object.entries(D.vocab))tokens[id]=s;
function word(w){
  const pieces=Array.from(encoder.encode(' '+w),b=>byteMap[b]);
  while(pieces.length>1){
    let at=-1,best=Infinity;
    for(let i=1;i<pieces.length;i++){
      const rank=ranks.get(pieces[i-1]+'\0'+pieces[i]);
      if(rank<best){best=rank;at=i;}
    }
    if(at<0)break;
    pieces.splice(at-1,2,pieces[at-1]+pieces[at]);
  }
  return pieces.map(s=>D.vocab[s]);
}
function encode(text,reg){
  const lookup=new Map(Object.entries(reg).map(([name,slot])=>[name.toLowerCase(),slot]));
  for(const f of ['city','colour','job'])for(const v of D.groups[f])lookup.set(v.toLowerCase(),v);
  return (text.toLowerCase().match(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu)||[]).flatMap(w=>lookup.has(w)?[I[lookup.get(w)]]:word(w));
}
function detokenize(ids,names){
  let s='',bytes=[];
  for(const id of [...ids,I.STOP]){
    if(id>=128){for(const ch of tokens[id])bytes.push(inverse[ch]);continue;}
    s+=new TextDecoder().decode(new Uint8Array(bytes));bytes=[];
    if(id===I.STOP)break;
    s+=' '+(names[V[id]]||V[id]);
  }
  return s.trim().replace(/ ([.,!?])/g,'$1');
}
function dot(w,off,x){
  let v=0;for(let j=0;j<x.length;j++)v+=w[off+j]*x[j];return v;
}
function linear(key,x){
  const w=W[key+'.weight'],b=W[key+'.bias'], y=zeros(w.length/x.length);
  for(let i=0;i<y.length;i++)y[i]=dot(w,i*x.length,x)+(b?b[i]:0);
  return y;
}
function rms(x,k){
  const a=W[k+'.weight'],v=1/Math.sqrt(1e-5+dot(x,0,x)/x.length);
  return x.map((t,i)=>t*v*a[i]);
}
function gelu(x){
  const z=Math.abs(x)/Math.SQRT2,t=1/(1+.3275911*z);
  const erf=1-(((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-z*z);
  return x*.5*(1+Math.sign(x)*erf);
}
function add(a,b){for(let i=0;i<a.length;i++)a[i]+=b[i];return a;}
function decoder(){
  const caches=range(5).map(()=>[]);
  return (id,corner=null)=>{
    const x=W['emb.weight'].slice(id*96,id*96+96);
    if(corner)add(x,linear('observe',corner));
    const n=caches[0].length;
    for(let l=0;l<5;l++){
      const k='blocks.'+l+'.',qkv=linear(k+'qkv',rms(x,k+'r1')),y=zeros(96);
      for(let i=0;i<192;i+=2){
        const a=n*Math.pow(10000,-(i%32)/32),u=qkv[i],v=qkv[i+1];
        qkv[i]=u*Math.cos(a)-v*Math.sin(a);qkv[i+1]=u*Math.sin(a)+v*Math.cos(a);
      }
      caches[l].push(qkv);
      for(let h=0;h<96;h+=32){
        const probs=caches[l].map(row=>{
          let r=0;for(let j=h;j<h+32;j++)r+=qkv[j]*row[96+j];return r/Math.sqrt(32);
        });
        let total=0,mx=Math.max(...probs);
        for(let j=0;j<probs.length;j++)total+=probs[j]=Math.exp(probs[j]-mx);
        caches[l].forEach((row,a)=>{for(let j=h;j<h+32;j++)y[j]+=probs[a]/total*row[192+j];});
      }
      add(x,linear(k+'out',y));
      add(x,linear(k+'down',linear(k+'up',rms(x,k+'r2')).map(gelu)));
    }
    return rms(x,'norm');
  };
}
function feed(forward,ids){let z;for(const id of ids)z=forward(id);return z;}
function choose(z,opts){
  let best=-Infinity,answer=0;
  for(const i of opts){const s=dot(W['emb.weight'],96*i,z);if(s>best){best=s;answer=i;}}
  return answer;
}
const ids=words=>words.map(v=>I[v]), edges=['trusts','helps','follows'];
const adapted=Object.assign({},W);
for(const [key,s] of Object.entries(window.ADAPT.weights)){
  const bin=atob(s),a=new Uint8Array(bin.length);
  for(let i=0;i<a.length;i++)a[i]=bin.charCodeAt(i);
  adapted[key]=new Float32Array(a.buffer);
}
const original=W,tagIds=ids(['THEN',...D.people,...D.fields,'STOP']);

const H=window.PHRASING,params={},memo=new Map();
for(const [key,s] of Object.entries(H.weights)){
  const bin=atob(s),bytes=new Uint8Array(bin.length);
  for(let j=0;j<bytes.length;j++)bytes[j]=bin.charCodeAt(j);
  params[key]=new Float32Array(bytes.buffer);
}
function dense(key,x){
  const w=params[key+'.weight'],b=params[key+'.bias'],out=zeros(w.length/x.length);
  for(let j=0;j<out.length;j++)out[j]=dot(w,j*x.length,x)+(b?b[j]:0);
  return out;
}
const norm=v=>v.map(t=>t*5/Math.max(1e-6,Math.sqrt(dot(v,0,v))));
function spelling(key){
  const chars=Array.from('^'+key+'$'),v=zeros(256);
  for(let i=0;i<chars.length;i++){
    let h=0;
    for(let j=i;j<Math.min(i+4,chars.length);j++){
      h=(h*131+chars[j].codePointAt(0))&255;
      if(j!==i)v[h]++;
    }
  }
  return norm(v);
}
function feature(word,slot){
  const key=slot?'<'+slot+'>':word.toLowerCase();
  if(!memo.has(key)){
    const fn=decoder(),prev=feed(fn,[I.BOS,...(slot?[I[slot]]:encode(word,{}))]),end=fn(I.ACT);
    const label=V[choose(end,tagIds)];
    if(memo.size>=4096)memo.clear();
    memo.set(key,{vec:[...norm(prev),...norm(end),...spelling(key.toLowerCase())],emit:label==='THEN'?'':label});
  }
  return memo.get(key);
}
function validate(output,names){
  const rejected={person:'',fields:[]};
  if(output.length<3||output.length>8||output.at(-1)!=='STOP'||!Object.hasOwn(names,output[0]))return rejected;
  const fields=output.slice(1,-1);
  if(!D.fields.includes(fields.at(-1))||!fields.slice(0,-1).every(k=>edges.includes(k)))return rejected;
  return {person:names[output[0]],fields};
}
function decodeQuestion(question,reg){
  const words=question.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu)||[];
  if(!words.length||words.length>80||words.some(w=>w.length>40))throw Error('Enter one short question.');
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const byName=new Map(Object.entries(reg).map(([k,v])=>[k.toLowerCase(),v]));
  const slots=words.map(w=>byName.get(w.toLowerCase())),start=slots.findIndex(Boolean);
  let representations;
  try{
    W=adapted;
    representations=words.map((word,i)=>feature(word,slots[i]));
  }finally{W=original;}
  const oldPlan=validate(representations.map(t=>t.emit).filter(Boolean),names);
  const oldDecisions=words.map((word,i)=>({word,emit:names[representations[i].emit]||representations[i].emit}));
  const z=representations.map(({vec},i)=>{
    const flags=[0,0,0];
    flags[i<start?0:i===start?1:2]=3;
    return dense('word',[...vec,...flags]).map(x=>Math.max(0,x));
  });
  const zero=zeros(96),pool=zeros(96);
  for(const row of z)for(let j=0;j<96;j++)pool[j]=Math.max(pool[j],row[j]);
  const global=dense('summary',pool);
  let best=0,at=-1,goal='';
  const ordinary=z.map((row,i)=>{
    const local=dense('context',[...row,...(z[i-1]||zero),...(z[i+1]||zero)]);
    const y=dense('output',row.map((v,j)=>v+Math.max(0,local[j]+global[j])));
    let k=0;
    for(let j=1;j<4;j++)if(y[j]>y[k])k=j;
    for(let j=4;j<H.labels.length;j++){
      const score=y[j]-y[k];
      if(score>best){best=score;at=i;goal=H.labels[j];}
    }
    return k?H.labels[k]:'';
  });
  const links=[];
  const decisions=words.map((word,i)=>{
    if(slots[i])return {word,emit:names[slots[i]],role:'start'};
    if(at===i)return {word,emit:goal,role:'target'};
    if(ordinary[i])links.push(ordinary[i]);
    return {word,emit:ordinary[i],role:ordinary[i]?'link':''};
  });
  const valid=slots.filter(Boolean).length===1&&at>=0&&!slots[at]&&links.length<6;
  const plan=valid?{person:names[slots[start]],fields:[...links,goal]}:{person:'',fields:[]};
  return {plan,oldPlan,decisions,oldDecisions,representations,slots};
}
const asText=(person,field,value)=>person+' '+({city:'lives in',job:'works as a',colour:'likes'}[field]||field)+' '+value+'.';
function run({depth=5,city='Perth',missing=false,disputed=false,reroute=false,question=''}={}){
  if(!Number.isInteger(depth)||depth<2||depth>6||!['Hobart','Perth'].includes(city))throw Error('Check depth and city.');
  const lanes=[['Lance','Alice','Orla','Rafi','Edda','Vera'],['Lance','Dana','Mara','Ivo','Nell','Otis']].map(a=>a.slice(0,depth));
  const route=['trusts','follows','helps','trusts','follows'].slice(0,depth-1).concat('city');
  const people=[...new Set(lanes.flat())],slots=[7,2,10,4,11,5,9,0,1,3,8];
  const reg=Object.fromEntries(people.map((s,n)=>[s,'P'+slots[n]]));
  const names=Object.fromEntries(Object.entries(reg).map(([s,k])=>[k,s]));
  const sources=['Mia','Jin','Uma','Nell'];
  const grid=new window.CellGrid(7);
  const claims=[];
  function store(source,person,field,value){
    claims.push({source,person,field,value,text:asText(person,field,value)});
    grid.write('S'+sources.indexOf(source),reg[person],field,reg[value]||value);
  }
  const active=Number(reroute),other=1-active;
  const edit=Math.floor((depth-1)/2);
  if(!(missing&&edit===0))store('Mia','Lance',route[0],lanes[active][1]);
  for(const lane of [other,active]){
    for(let i=1;i<depth-1;i++){
      if(lane===active&&missing&&i===edit)continue;
      store('Mia',lanes[lane][i],route[i],lanes[lane][i+1]);
    }
  }
  if(disputed&&!missing)store('Jin',lanes[active][edit],route[edit],lanes[other][edit+1]);
  for(const lane of [other,active])store('Mia',lanes[lane].at(-1),'city',lane?'Sydney':city);
  if(!question.trim()){
    const subject=route.slice(0,-1).reduce((p,v)=>'the person '+p+' '+v,'Lance');
    question='Where does '+subject+' live?';
  }
  const {plan,oldPlan,decisions,oldDecisions}=decodeQuestion(question,reg);
  const read=(program,cell)=>execute(program,cell,reg,grid,claims);
  return {question,claims,lanes,route,plan,oldPlan,decisions,oldDecisions,grid:read(plan,true),exact:read(plan,false),old:read(oldPlan,false),
          frames:grid.frames,pulses:grid.pulses,probe:claims.at(-1),ticks:7,model:'1M · contextual roles',checkpoint:window.PHRASING.id};
}

function execute(program,cell,reg,grid,claims){
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const sources=['Mia','Jin','Uma','Nell'];
  function lookup(p,field){
    if(cell){
      const t=grid.trace(reg[p],[field])[0];
      return {value:names[t.value]||t.value,sources:t.sources.map(s=>sources[Number(s.slice(1))])};
    }
    const rows=claims.filter(c=>c.person===p&&c.field===field);
    const vals=[...new Set(rows.map(c=>c.value))];
    return {value:vals.length>1?'Conflict':vals[0]||'Unknown',sources:rows.map(c=>c.source)};
  }
  const trace=[];
  let person=program.person;
  for(const field of program.fields){
    if(field.startsWith('inverse:')){
      const found=[],by=new Set();
      for(const p of Object.keys(reg)){
        const t=lookup(p,field.slice(8));
        if(t.value===person){found.push(p);for(const src of t.sources)by.add(src);}
      }
      trace.push({person,field,value:found.join(', ')||'Unknown',sources:[...by]});
      break;
    }
    const row=lookup(person,field);
    trace.push({person,field,...row});
    if(['Conflict','Unknown'].includes(row.value))break;
    person=row.value;
  }
  const tail=trace.at(-1),answer=tail?.value||'Unknown';
  const reply=!tail?'I couldn’t form a read plan.':answer==='Unknown'?'I don’t know.':
    answer==='Conflict'?'The sources disagree.':tail.field.startsWith('inverse:')?
    tail.person+' is '+({'inverse:trusts':'trusted','inverse:helps':'helped','inverse:follows':'followed'}[tail.field])+' by '+answer.replace(', ',' and ')+'.':
    asText(tail.person,tail.field,answer);
  return {trace,answer,reply};
}
function adaptedFeature(w,slot){
  try{W=adapted;return feature(w,slot).vec;}finally{W=original;}
}
function nativeWrite(text,reg,source){
  const fn=decoder(),z=feed(fn,[I.SAY,I[source],...encode(text,reg),I.ACT]);
  const op=V[choose(z,ids(['WRITE','READ','RETRACT','CLARIFY','REPLY']))];
  if(op!=='WRITE'&&op!=='RETRACT')return null;
  const p=V[choose(fn(I[op]),ids(D.people))],f=V[choose(fn(I[p]),ids(D.fields))];
  const v=op==='WRITE'?V[choose(fn(I[f]),ids(D.groups[f]))]:'Unknown';
  return [op,source,p,f,v];
}
window.Lab12={adaptedFeature,nativeWrite,run,decodeQuestion,read:execute};
})();
