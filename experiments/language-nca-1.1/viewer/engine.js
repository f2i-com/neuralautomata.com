/* Language NCA 1.1, based on the frozen 1.0 reader. One CPU-only FP32 decoder for both stores. */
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
function actions(seq){
  const n=seq.length;
  if(!n)return ['WRITE','READ','RETRACT','CLARIFY','REPLY'];
  if(seq[0]==='CLARIFY')return ['STOP'];
  if(n===1)return D.people;
  if(n===2)return D.fields;
  if(seq[0]==='READ'&&edges.includes(seq[n-1])&&n<8)return [...D.fields,'STOP'];
  if(seq[0]==='WRITE'&&n===3)return D.groups[seq[2]];
  return ['STOP'];
}
function interpret(text,source,reg){
  const prefix=[I.SAY,I[source],...encode(text,reg),I.ACT];
  if(prefix.length>160)throw Error('Please shorten the question.');
  const fn=decoder(), out=[];
  let z=feed(fn,prefix);
  for(let n=0;n<9;n++){
    const next=choose(z,ids(actions(out)));
    out.push(V[next]);if(next===I.STOP)break;z=fn(next);
  }
  return out;
}
// Inference for Language NCA 1.1. The 1.0 whole-plan decoder remains a control.
const adapted=Object.assign({},W);
for(const [key,s] of Object.entries(window.ADAPT.weights)){
  const bin=atob(s),a=new Uint8Array(bin.length);
  for(let i=0;i<a.length;i++)a[i]=bin.charCodeAt(i);
  adapted[key]=new Float32Array(a.buffer);
}
const original=W,tagIds=ids(['THEN',...D.people,...D.fields,'STOP']);
function alignment(text,reg){
  const words=text.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu)||[];
  if(words.length>80||words.some(w=>w.length>40))throw Error('Please shorten the question.');
  const tagged=[];
  try{
    W=adapted;
    for(const word of words){
      const z=feed(decoder(),[I.BOS,...encode(word,reg),I.ACT]);
      const label=V[choose(z,tagIds)];
      tagged.push({word,emit:label==='THEN'?'':label});
    }
  }finally{W=original;}
  return tagged;
}
function validate(output,names){
  const rejected={person:'',fields:[]};
  if(output.length<3||output.length>8||output.at(-1)!=='STOP'||!Object.hasOwn(names,output[0]))return rejected;
  const fields=output.slice(1,-1);
  if(!D.fields.includes(fields.at(-1))||!fields.slice(0,-1).every(k=>edges.includes(k)))return rejected;
  return {person:names[output[0]],fields};
}
function decodeQuestion(question,reg){
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const tags=alignment(question,reg);
  const plan=validate(tags.map(t=>t.emit).filter(Boolean),names);
  const old=interpret(question,'S0',reg);
  const oldPlan=validate(old[0]==='READ'?old.slice(1):[],names);
  return {plan,oldPlan,decisions:tags.map(t=>({word:t.word,emit:names[t.emit]||t.emit}))};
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
  const {plan,oldPlan,decisions}=decodeQuestion(question,reg);
  function read(program,cell){
    const trace=[];
    let p=program.person;
    for(const field of program.fields){
      let value,by;
      if(cell){
        const res=grid.trace(reg[p],[field])[0];
        value=names[res.value]||res.value;
        by=res.sources.map(s=>sources[Number(s.slice(1))]);
      }else{
        const matches=claims.filter(c=>c.person===p&&c.field===field);
        by=matches.map(x=>x.source);
        const vals=Array.from(new Set(matches.map(x=>x.value)));
        value=vals.length>1?'Conflict':vals[0]||'Unknown';
      }
      trace.push({person:p,field,value,sources:by});
      if(['Unknown','Conflict'].includes(value))break;
      p=value;
    }
    const tail=trace.at(-1),answer=tail?.value||'Unknown';
    const reply=!tail?'I couldn’t form a read plan.':answer==='Unknown'?'I don’t know.':answer==='Conflict'?'The sources disagree.':asText(tail.person,tail.field,answer);
    return {trace,answer,reply};
  }
  return {question,claims,lanes,route,plan,oldPlan,decisions,grid:read(plan,true),exact:read(plan,false),old:read(oldPlan,false),
          frames:grid.frames,pulses:grid.pulses,probe:claims.at(-1),ticks:7,model:'1M · word alignment',checkpoint:window.ADAPT.id};
}
window.Lab11={run,decodeQuestion};
})();
