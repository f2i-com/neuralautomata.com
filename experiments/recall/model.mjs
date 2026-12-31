import {weights,vocab} from './weights.mjs';

const V=32,D=48,S=16,L=5,G=S*2+1;
const page=S*D,total=L*page;

function parameters(){
  const lengths={emb:V*D,cell:D*2*D,cellBias:D,route:G*D,routeBias:G,head:V*D,headBias:V};
  const p={};
  if(vocab.length!==V)throw new Error('Unexpected vocabulary size');
  for(const key of Object.keys(lengths)){
    if(weights[key]?.length!==lengths[key])throw new Error('Invalid parameter '+key);
    p[key]=Float32Array.from(weights[key]);
  }
  return p;
}

// One prepared graph for a whole token. State comes from the caller on each
// step so clearing a visit, editing a cell or restoring a snapshot is explicit.
async function graph(runtime,p){
  const nodes=[];
  function op(name,args){
    const id=nodes.length;
    nodes.push({id,op:name,...args});
    return id;
  }
  const input=(shape,data)=>op('input',data?{shape,data}:{shape});
  const part=(a,begin,shape)=>op('slice',{a,begin,shape,stride:[1,1]});
  const put=(a,b,begin)=>op('slice_scatter',{a,b,begin,stride:[1,1]});
  const add=(a,b)=>op('add',{a,b});
  const dot=(a,b)=>op('matmul',{a,b,transposed:true});
  const token=input([1]),prev=input([1,D]),first=input([1,D]),cells=input([L*S,D]);
  const emb=input([V,D],p.emb);
  const cell=input([D,2*D],p.cell),bias=input([D],p.cellBias);
  const empty=input([1,2*D],new Float32Array(2*D));
  function local(a,b){
    const pair=put(put(empty,a,[0,0]),b,[0,D]);
    return op('tanh',{a:add(dot(pair,cell),bias)});
  }
  const x=op('index_select',{a:emb,b:token,axis:0});
  const h1=local(x,prev),h2=local(h1,first);
  const gates=add(dot(h2,input([G,D],p.route)),input([G],p.routeBias));
  const writes=op('sigmoid',{a:part(gates,[0,0],[1,S])});
  const reads=op('softmax',{a:part(gates,[0,S],[1,S+1])});
  const old=part(cells,[0,0],[S,D]);
  const change=op('mul',{a:op('reshape',{a:writes,shape:[S,1]}),b:op('sub',{a:x,b:old})});
  const written=add(old,change);
  // Rows S...L*S shift from the previous state, never the current write.
  const shifted=put(cells,part(cells,[0,0],[(L-1)*S,D]),[S,0]);
  const next=put(shifted,written,[0,0]);
  const read=op('matmul',{a:part(reads,[0,0],[1,S]),b:part(next,[(L-1)*S,0],[S,D])});
  const head=add(dot(h2,input([V,D],p.head)),input([V],p.headBias));
  const logits=add(head,dot(read,emb));
  const results={logits,reads,writes,cells:next,prev:x,first:h1};
  const outputs=Object.keys(results).map(name=>({name,id:results[name]}));
  const session=await runtime.prepare({version:4,nodes,outputs});
  return {
    async run(id,m){
      const args={[token]:[id],[prev]:m.prev,[first]:m.first,[cells]:m.cells};
      const result=await session.run({inputs:args});
      const out={};
      for(const {name} of outputs)out[name]=new Float32Array(result.outputs[name].data);
      return out;
    },
    dispose(){session.dispose()}
  };
}

// Linear weights stay in PyTorch output-by-input order. The inner loop is
// shared by the local projection, router, language head and embedding read.
function project(x,w,b,activate=false){
  const y=new Float32Array(w.length/x.length);
  let offset=0;
  for(let j=0;j<y.length;j++){
    let sum=0;
    for(let k=0;k<x.length;k+=4,offset+=4){
      sum+=w[offset]*x[k]+w[offset+1]*x[k+1]+w[offset+2]*x[k+2]+w[offset+3]*x[k+3];
    }
    if(b)sum+=b[j];
    y[j]=activate?Math.tanh(sum):sum;
  }
  return y;
}

function portable(p){
  const pair=new Float32Array(2*D);
  function local(a,b){
    pair.set(a);
    pair.set(b,D);
    return project(pair,p.cell,p.cellBias,true);
  }
  return {
    run(id,m){
      const x=p.emb.slice(id*D,(id+1)*D);
      const first=local(x,m.prev),h2=local(first,m.first);
      const gates=project(h2,p.route,p.routeBias);
      const writes=new Float32Array(S),reads=new Float32Array(S+1);
      let peak=gates[S],sum=0;
      for(let s=0;s<S;s++){
        writes[s]=1/(1+Math.exp(-gates[s]));
        peak=Math.max(peak,gates[S+s+1]);
      }
      // The final option participates in normalisation but contributes no value.
      for(let s=0;s<=S;s++){
        reads[s]=Math.exp(gates[S+s]-peak);
        sum+=reads[s];
      }
      for(let s=0;s<=S;s++)reads[s]/=sum;
      const cells=new Float32Array(total),value=new Float32Array(D);
      cells.set(m.cells.subarray(0,total-page),page);
      for(let s=0;s<S;s++)for(let i=0;i<D;i++){
        const j=s*D+i,old=m.cells[j];
        cells[j]=old+writes[s]*(x[i]-old);
        value[i]+=reads[s]*cells[total-page+j];
      }
      const logits=project(h2,p.head,p.headBias),memory=project(value,p.emb);
      for(let j=0;j<V;j++)logits[j]+=memory[j];
      return {logits,reads,writes,cells,prev:x,first};
    },
    dispose(){}
  };
}

function restorePart(values,length){
  if(!Array.isArray(values)||values.length!==length)throw new Error('Invalid snapshot shape');
  const out=new Float32Array(length);
  for(let i=0;i<length;i++){
    if(!Number.isFinite(values[i])||!Number.isFinite(Math.fround(values[i])))throw new Error('Invalid snapshot value');
    out[i]=values[i];
  }
  return out;
}

export async function recall(runtime=null){
  const p=parameters();
  const engine=runtime?await graph(runtime,p):portable(p);
  let revision=0,disposed=false;
  function blank(cells,prev,first){
    revision++;
    Object.assign(m,{cells,prev,first,logits:new Float32Array(V),
      writes:new Float32Array(S),reads:new Float32Array(S+1)});
  }
  const m={
    reset(){blank(new Float32Array(total),new Float32Array(D),new Float32Array(D))},
    clearContext(){
      revision++;
      m.prev.fill(0);
      m.first.fill(0);
    },
    async step(id){
      if(disposed)throw new Error('Model disposed');
      if(!Number.isInteger(id)||id<0||id>=V)throw new RangeError('Invalid token');
      const before=revision;
      const next=await engine.run(id,m);
      if(before===revision)Object.assign(m,next);
      return m.logits;
    },
    snapshot(){return {cells:Array.from(m.cells),prev:Array.from(m.prev),first:Array.from(m.first)}},
    restore(snapshot){
      blank(restorePart(snapshot?.cells,total),restorePart(snapshot?.prev,D),restorePart(snapshot?.first,D));
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      revision++;
      engine.dispose();
    }
  };
  m.reset();
  return m;
}
