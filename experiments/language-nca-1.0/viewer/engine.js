/* Language NCA 1.0. One CPU-only FP32 decoder for both stores. */
(()=>{
'use strict';
const D=window.LNCA_DATA, V=D.words, I=Object.fromEntries(V.map((w,i)=>[w,i]));
const W={}, zeros=n=>new Float32Array(n), range=n=>Array.from({length:n},(_,i)=>i);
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
function draft(person,field,value,names){
  const fn=decoder(), out=[],allowed=range(4096);
  let h=feed(fn,ids(['REPLY',person,field,value,'ACT']));
  for(let j=0;j<15;j++){
    const i=choose(h,allowed);
    if(i===I.STOP)break;
    out.push(i);h=fn(i);
  }
  return detokenize(out,names);
}
function tick(x,u){
  return range(16).map(i=>{
    const input=zeros(192);
    [i,i-4,i%4===3?-1:i+1,i+4,i%4===0?-1:i-1].forEach((v,j)=>{if(x[v])input.set(x[v],32*j);});
    if(!i&&u)input.set(u,160);
    const both=linear('cell.b',linear('cell.a',input).map(gelu));
    return x[i].map((a,j)=>a+(Math.tanh(both[j])-a)/(1+Math.exp(-both[j+32])));
  });
}
function digest(s){
  let h=2166136261;
  for(const b of encoder.encode(JSON.stringify(s)))h=Math.imul(h^b,16777619);
  return (h>>>0).toString(16).padStart(8,'0');
}
function checked(p,f,v){
  if(v==='Unknown')return "I don't know.";
  if(v==='Conflict')return 'The sources disagree.';
  return p+' '+({city:'lives in',job:'works as a',colour:'likes'}[f]||f)+' '+v+'.';
}
function run({city='Perth',subject='Lance',target='Alice',ticks=7,disputed=false,question}={}){
  if(![1,4,7,14].includes(ticks))throw Error('Unsupported tick count');
  if(city!==null&&!D.groups.city.includes(city))throw Error('Unsupported city');
  if(![subject,target].every(s=>/^\p{L}[\p{L}\p{N}]{0,39}$/u.test(s))||subject.toLowerCase()===target.toLowerCase())throw Error('Use two different one-word names.');
  const reg={[subject]:'P7',[target]:'P2'},names={P7:subject,P2:target};
  const name=s=>names[s]||s;
  const input=[['S0','Mia',subject+' trusts '+target+'.']];
  if(city)input.push(['S0','Mia',target+' lives in '+city+'.']);
  if(disputed)input.push(['S1','Jin',target+' lives in Sydney.']);
  const frames=[], events=[],log=[];
  let cells=range(16).map(()=>zeros(32));
  function apply(cmd){
    const injection=linear('inject',feed(decoder(),ids(cmd)));
    for(let j=0;j<ticks;j++){
      cells=tick(cells,j?null:injection);frames.push(cells.map(v=>Array.from(v)));
    }
  }
  const claims=input.map(([src,source,text])=>{
    const op=interpret(text,src,reg);
    log.push(op);
    const [action,p,f,v]=op;
    if(action==='WRITE'||action==='RETRACT'){
      const value=action==='WRITE'?v:'Unknown';
      apply([action,src,p,f,value,'STOP']);
      events.push({p,f,source,value});
    }
    return {source,text,action,person:name(p),field:f,value:name(v)};
  });
  // All attention state is command-local. Each read starts with a new decoder.
  const memHash=digest(events);
  const ledger=events.map(({p,f,source,value},i)=>{
    const retract=value==='Unknown';
    const prev=events.slice(0,i).findLastIndex(e=>e.p===p&&e.f===f&&e.source===source);
    return {v:1,seq:i+1,op:retract?'RETRACT':'WRITE',source,person:name(p),field:f,
      value:retract?null:name(value),span:null,messenger:null,polarity:1,time:'current',
      certainty:'confirmed',reason:retract?'withdrawal':'statement',supersedes:prev<0?null:prev+1,evidence:[]};
  });
  question=question||'Where does the person '+subject+' trusts live?';
  const query=interpret(question,'S0',reg);
  const fields=query[0]==='READ'?query.slice(2,-1):[];
  function walk(grid){
    let p=query[1],v='Unknown',f='',trace=[];
    for(f of fields){
      let sources=[];
      if(grid){
        const query=['READ',p,f,'STOP'];
        apply(query);
        const fn=decoder();feed(fn,ids(query));
        const z=fn(I.OBS,cells[15]);v=V[choose(z,ids([...D.groups[f],'Unknown','Conflict']))];
      }else{
        const selected=new Map();
        for(const e of events)if(e.p===p&&e.f===f){
          if(e.value==='Unknown')selected.delete(e.source);else selected.set(e.source,e.value);
        }
        sources=Array.from(selected.keys());
        const vs=Array.from(new Set(selected.values()));v=vs.length>1?'Conflict':vs[0]||'Unknown';
      }
      trace.push({person:name(p),field:f,value:name(v),sources});
      if(v==='Unknown'||v==='Conflict')break;
      if(trace.length<fields.length)p=v;
    }
    return {trace,answer:name(v),reply:checked(name(p),f,name(v)),draft:f?draft(p,f,v,names):''};
  }
  const exact=walk(false),grid=walk(true);
  return {model:D.name,frozen:D.frozen,digest:memHash,ledger,claims,question,plan:{person:name(query[1]),fields},
          exact,grid:{...grid,frames,cells:cells.map(r=>Array.from(r)),ticks:frames.length},commands:log,query};
}
window.LNCA={run,summary:D.summary,encode,interpret};
})();
