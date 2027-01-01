// A bounded online competitive map. One 2×2 neighbourhood can hold four
// pieces of local evidence for the same key. The directory contains labels
// and generations only. The payload does not enter a prototype or replay log.
const W=16, N=W*W, D=64, CAPACITY=N/4, LIMIT=512;
const modes=['learned','copies-only','frozen','random'];
const norm=s=>s.normalize('NFC').trim().replace(/\s+/g,' ');
const key=s=>norm(s).toLowerCase();
function label(s,limit){
  if(typeof s!=='string'||!norm(s)||norm(s).length>limit||/[\x00-\x1f\x7f]/.test(s))
    throw Error('Use plain text of up to '+limit+' characters.');
  return norm(s);
}
const identity=(s,r)=>JSON.stringify([key(s),key(r)]);
const root=i=>i&~(W+1);
const tile=i=>{const j=root(i);return [j,j+1,j+W,j+W+1]};
const indices=Array.from({length:N},(_,i)=>i);
const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function rng(seed){
  let x=(seed>>>0)||170221;
  return ()=>{
    x^=x<<13;x^=x>>>17;x^=x<<5;
    return (x>>>0)/4294967296;
  };
}
function shuffle(items,seed){
  const random=rng(seed);
  for(let i=items.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}
function unit(x){
  let scale=0;
  for(let j=0;j<x.length;j++)scale+=x[j]*x[j];
  scale=127/Math.sqrt(scale||1);
  for(let j=0;j<x.length;j++)x[j]=Math.round(scale*x[j])||0;
  return x;
}
// Two feature channels give person and relation equal influence. Hashing
// signed trigrams and the full label works even on previously unseen words.
// Different spellings may collide, so the reader always verifies the label.
function features(subject,relation){
  const out=[];
  for(const value of [subject,relation]){
    const block=Array(D/2).fill(0),s=' '+key(value)+' ';
    const add=(str,amount)=>{
      let h=2166136261;
      for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);
      h=Math.imul(h^(h>>>16),0x45d9f3b);
      block[(h>>>12)&31]+=(h<0?-amount:amount);
    };
    for(let i=0;i<s.length-2;i++)add(s.slice(i,i+3),1);
    add(s,2*Math.sqrt(s.length-2));
    out.push(...unit(block));
  }
  return unit(out);
}
function distance(a,b){
  let d=0;
  for(let j=0;j<D;j++)d+=(a[j]-b[j])**2;
  return d;
}
// Toroidal radius-three neighbourhood, precomputed once for wake and replay.
const near=indices.map(i=>{
  const out=[];
  for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){
    const r=x*x+y*y;
    if(r<=9)out.push([((Math.floor(i/W)+y+W)%W)*W+((i%W+x+W)%W),r]);
  }
  return out;
});

export function createGrid({mode='learned',seed=47821}={}){
  if(!modes.includes(mode)||!integer(seed,0xffffffff))throw Error('Invalid grid settings.');
  let labels,prototypes,sites,pending,sleeps,revision;
  function reset(){
    const random=rng(seed);
    prototypes=indices.map(()=>unit(Array.from({length:D},()=>random()-.5)));
    sites=Array(N).fill(null);
    labels=[];pending=[];revision=0;sleeps=0;
  }
  reset();
  function find(s,r){
    if(typeof s!=='string'||typeof r!=='string')return -1;
    const id=identity(s,r);
    return labels.findIndex(l=>l.key===id);
  }
  const live=i=>sites[i]&&sites[i]!==-1;
  const occupied=()=>indices.filter(live);
  const positions=id=>id<0?[]:indices.filter(i=>sites[i]?.id===id);
  const locate=(s,r)=>positions(find(s,r));
  function stats(){
    const list=occupied(),readable=new Set(list.map(i=>sites[i].id)).size;
    return {width:W,size:N,capacity:CAPACITY,known:labels.length,readable,lost:labels.length-readable,
      copies:list.length,damaged:sites.filter(v=>v===-1).length,traces:pending.length,sleeps,revision};
  }
  function probe(s,r){
    const id=find(s,r);
    if(id<0)return {value:null,rank:null,index:null};
    return select(id);
  }
  async function rankedProbe(s,r,score){
    const id=find(s,r);
    if(id<0||!score)return probe(s,r);
    const input=labels[id].x,atRevision=revision,board=sites;
    const distances=await score(input,prototypes);
    if(board!==sites||atRevision!==revision)throw Error('The board changed. Please ask again.');
    return select(id,distances);
  }
  function select(id,distances=null){
    const input=labels[id].x;
    // A competitive read ranks all surviving cells. A near miss must never
    // substitute a semantically similar key for an erased or corrected fact.
    const cells=occupied().map(i=>[i,distances?distances[i]:distance(input,prototypes[i])]);
    cells.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
    for(let k=0;k<cells.length;k++){
      const i=cells[k][0],record=sites[i];
      if(record.id===id&&record.revision===labels[id].revision)
        return {value:record.value,rank:k+1,index:i};
    }
    return {value:null,rank:null,index:null};
  }
  const read=(s,r)=>probe(s,r).value;
  const keys=()=>labels.map(({subject,relation})=>({subject,relation}));
  function entries(){
    // Bulk display is one grid scan. The interactive reader above uses
    // competitive ranking instead. Neither keeps a separate list of values.
    const visible=new Map();
    for(const record of sites){
      if(record&&record!==-1&&record.revision===labels[record.id].revision)
        visible.set(record.id,record.value);
    }
    const out=[];
    for(const [id,{subject,relation}] of labels.entries()){
      if(visible.has(id))out.push({subject,relation,value:visible.get(id)});
    }
    return out;
  }
  function winner(x,options){
    let min=Infinity,best;
    for(const i of options){
      const d=distance(x,prototypes[i]);
      if(d<min){min=d;best=i}
    }
    return best;
  }
  function recruit(x){
    const used=new Set(occupied().map(root));
    const free=indices.filter(i=>!used.has(root(i)));
    const awake=free.filter(i=>sites[i]!==-1);
    // Destroyed prototypes are zeroed. Do not let that artificially lower
    // their distance and attract every subsequent write to a damaged unit.
    if(mode==='random'||!awake.length){
      const eligible=awake.length?awake:free;
      return eligible[Math.floor(rng(seed^Math.imul(revision+1,2654435761))()*eligible.length)];
    }
    return winner(x,awake);
  }
  // Online competitive learning, with strong plasticity at the winner,
  // gentler updates to nearby free cells and low interference elsewhere.
  function learn(i,id,replay){
    if(mode!=='learned'&&!(mode==='copies-only'&&!replay))return;
    const x=labels[id].x;
    for(const [j,r] of near[i]){
      if(sites[j]===-1)continue;
      const rate=sites[j]?.id===id ? (replay ? .68 : .55) :
        live(j) ? .016 : (replay ? .25 : .56)/(1+.25*r);
      const w=prototypes[j];
      for(let k=0;k<D;k++)w[k]+=rate*(x[k]-w[k]);
      unit(w);
    }
  }
  function teach(subject,relation,value){
    subject=label(subject,128);relation=label(relation,128);value=label(value,256);
    let id=find(subject,relation);
    const updated=id>=0;
    if(!updated){
      if(labels.length>=CAPACITY)throw Error('Memory holds 64 distinct facts. Correct an existing fact or clear memory.');
      id=labels.length;
      labels.push({subject,relation,key:identity(subject,relation),x:features(subject,relation)});
    }
    const x=labels[id].x,old=positions(id);
    const first=old.length?winner(x,old):recruit(x);
    labels[id].revision=++revision;
    // Replace every old copy as one synchronous operation. A fresh pair
    // starts side by side. Editing a consolidated memory retains its spread.
    const targets=new Set([...old,first,first^1]);
    for(const i of targets)sites[i]={id,revision,value};
    learn(first,id,false);
    pending.push(id);
    if(pending.length>LIMIT)pending.shift();
    return {updated,copies:targets.size,revision};
  }
  function damage(percent,damageSeed=113){
    if(!Number.isFinite(percent)||percent<0||percent>100||!integer(damageSeed,0xffffffff))
      throw Error('Use a percentage from 0 to 100 and a non-negative 32-bit seed.');
    let erased=0;
    const n=Math.round(N*percent/100);
    for(const i of shuffle(indices.slice(),damageSeed).slice(0,n)){
      if(live(i))erased++;
      sites[i]=-1;
      prototypes[i].fill(0);
    }
    const {lost,readable}=stats();
    return {erased,lost,readable};
  }
  function sleep(){
    const before=occupied().length;
    let repaired=0,reinforced=0,replayed=0;
    // Copy synchronously from local Moore neighbours only. A tile with
    // no surviving current copy cannot obtain a value from its label.
    const next=sites.slice();
    for(const i of indices){
      if(live(i))continue;
      const j=tile(i).find(live);
      if(j!==undefined){
        next[i]={...sites[j]};
        if(sites[i]===-1){
          prototypes[i]=prototypes[j].slice();
          repaired++;
        }else reinforced++;
      }else{
        next[i]=null;
        // Reinitialise a completely erased unit without recreating a fact.
        if(sites[i]===-1){
          const random=rng(seed^Math.imul(i+1,2246822519));
          prototypes[i]=unit(Array.from({length:D},()=>random()-.5));
        }
      }
    }
    sites=next;
    // Rehearse each surviving association once, prioritising recently
    // touched keys. A second pass improves the local prototype match.
    const recent=new Set(pending);
    const order=shuffle(labels.map((_,i)=>i),seed^Math.imul(++sleeps,2246822519));
    order.sort((a,b)=>Number(recent.has(b))-Number(recent.has(a)));
    for(const id of order){
      const options=positions(id);
      if(!options.length)continue;
      if(recent.has(id)&&mode==='learned')replayed++;
      for(let epoch=0;epoch<2;epoch++)learn(winner(labels[id].x,options),id,true);
    }
    const merged=pending.length-recent.size;
    pending=[];
    const {copies:after,lost}=stats();
    return {before,after,repaired,reinforced,merged,replayed,lost};
  }
  function save(){
    return {schema:1,mode,seed,sleeps,revision,pending:pending.slice(),
      labels:labels.map(l=>[l.subject,l.relation,l.revision]),
      records:occupied().map(i=>[i,sites[i].id,sites[i].revision,sites[i].value]),
      holes:indices.filter(i=>sites[i]===-1),
      weights:prototypes.map(row=>row.slice())};
  }
  function load(snapshot){
    const check=ok=>{if(!ok)throw Error('Invalid cellular memory snapshot.')};
    const array=(a,n)=>Array.isArray(a)&&a.length===n;
    const list=(a,n)=>Array.isArray(a)&&a.length<=n;
    check(snapshot?.schema===1&&snapshot.mode===mode&&snapshot.seed===seed);
    const {revision:v,sleeps:z,labels:ls,weights,records,holes,pending:ps}=snapshot;
    check(integer(v,1e12)&&integer(z,1e12)&&list(ls,CAPACITY)&&array(weights,N)&&
      list(records,N)&&list(holes,N)&&list(ps,LIMIT)&&ps.every(id=>integer(id,ls.length-1)));
    const unique=new Set(),generations=new Set();
    const restored=ls.map(row=>{
      check(array(row,3));
      const [s,r,gen]=row;
      check(integer(gen,v)&&gen>0&&label(s,128)===s&&label(r,128)===r);
      const k=identity(s,r);
      check(!unique.has(k)&&!generations.has(gen));
      unique.add(k);generations.add(gen);
      return {subject:s,relation:r,key:k,x:features(s,r),revision:gen};
    });
    check(unique.size===ls.length&&(!v?!ls.length:generations.has(v)));
    const data=Array(N).fill(null),tiles=new Map(),owners=new Map(),values=new Map();
    for(const i of holes){check(integer(i,N-1)&&data[i]===null);data[i]=-1}
    for(const row of records){
      check(array(row,4));
      const [i,id,gen,value]=row;
      check(integer(i,N-1)&&integer(id,ls.length-1)&&data[i]===null&&restored[id].revision===gen);
      check(value===label(value,256)&&(!values.has(id)||values.get(id)===value));
      check((!tiles.has(id)||tiles.get(id)===root(i))&&(!owners.has(root(i))||owners.get(root(i))===id));
      tiles.set(id,root(i));owners.set(root(i),id);values.set(id,value);
      data[i]={id,revision:gen,value};
    }
    const matrix=[];
    for(const row of weights){
      check(array(row,D));
      for(const w of row)check(Number.isInteger(w)&&Math.abs(w)<=127);
      matrix.push(row.slice());
    }
    labels=restored;prototypes=matrix;sites=data;revision=v;sleeps=z;pending=ps.slice();
  }
  return {teach,read,probe,rankedProbe,keys,locate,entries,sleep,damage,save,load,reset,stats,
    cells:()=>sites.map(x=>x===null?0:x===-1?-1:x.id+1)};
}
