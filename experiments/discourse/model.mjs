import {weights,vocab} from './weights.mjs';

const V=vocab.length,D=48,S=16,L=5,REF=79;
const content=id=>id>3&&id!==11;
const page=S*D,total=L*page;

function parameters(){
  const lengths={emb:V*D,cell:D*2*D,cellBias:D,attention:2*D,route:S*D,routeBias:S,head:V*D,headBias:V,retain:V};
  const p={};
  if(V!==80||vocab[REF]!=='<ref>'||vocab[0]!=='<start>'||vocab[1]!=='<visit>'||vocab[2]!=='.'||vocab[3]!=='?'||vocab[11]!=='<end>')
    throw new Error('Unexpected special token order');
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
  const mul=(a,b)=>op('mul',{a,b});
  const dot=(a,b)=>op('matmul',{a,b,transposed:true});
  const token=input([1]),prev=input([1,D]),first=input([1,D]),cells=input([L*S,D]);
  const totals=input([2,D]),mass=input([2,1]);
  const word=input([1]),statement=input([1]),question=input([1]);
  const emb=input([V,D],p.emb);
  const cell=input([D,2*D],p.cell),bias=input([D],p.cellBias);
  const empty=input([1,2*D],new Float32Array(2*D));
  function local(a,b){
    const pair=put(put(empty,a,[0,0]),b,[0,D]);
    return op('tanh',{a:add(dot(pair,cell),bias)});
  }
  // Each token supplies its own learned update rate. A pronoun uses the
  // incoming focus for its embedding, before its own update is applied.
  const focus=input([1,D]);
  const raw=op('index_select',{a:emb,b:token,axis:0});
  const rate=op('sigmoid',{a:op('index_select',{a:input([V],p.retain),b:token,axis:0})});
  const nextFocus=add(focus,mul(rate,op('sub',{a:raw,b:focus})));
  const ref=op('eq',{a:token,b:input([1],[REF])});
  const x=op('where',{c:ref,a:focus,b:raw});
  const h1=local(x,prev),h2=local(h1,first);
  // Two learned mixtures summarise the entire clause. Both are read from
  // the previous state, so punctuation never contributes to either mixture.
  const a=op('reshape',{a:op('exp',{a:dot(x,input([2,D],p.attention))}),shape:[2,1]});
  const sums=mul(add(totals,mul(a,x)),word);
  const masses=mul(add(mass,a),word);
  const pools=op('div',{a:totals,b:add(mass,input([1],[1e-8]))});
  const key=part(pools,[0,0],[1,D]),value=part(pools,[1,0],[1,D]);
  const gates=add(dot(key,input([S,D],p.route)),input([S],p.routeBias));
  const writes=mul(op('sigmoid',{a:gates}),statement);
  const reads=mul(op('softmax',{a:gates}),question);
  const old=part(cells,[0,0],[S,D]);
  const change=mul(op('reshape',{a:writes,shape:[S,1]}),op('sub',{a:value,b:old}));
  const written=add(old,change);
  // Rows S...L*S shift from the previous state, never the current write.
  const shifted=put(cells,part(cells,[0,0],[(L-1)*S,D]),[S,0]);
  const next=put(shifted,written,[0,0]);
  const read=op('matmul',{a:reads,b:part(next,[(L-1)*S,0],[S,D])});
  const head=add(dot(h2,input([V,D],p.head)),input([V],p.headBias));
  const logits=add(head,dot(read,emb));
  const results={logits,reads,writes,cells:next,prev:x,first:h1,totals:sums,mass:masses,focus:nextFocus};
  const outputs=Object.keys(results).map(name=>({name,id:results[name]}));
  const session=await runtime.prepare({version:4,nodes,outputs});
  return {
    async run(id,m){
      const args={[token]:[id],[prev]:m.prev,[first]:m.first,[cells]:m.cells,[focus]:m.focus,
        [totals]:m.totals,[mass]:m.mass,[word]:[+content(id)],[statement]:[+(id===2)],[question]:[+(id===3)]};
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
      const raw=p.emb.slice(id*D,(id+1)*D);
      const rate=Math.fround(1/(1+Math.exp(-p.retain[id])));
      const focus=new Float32Array(D);
      for(let i=0;i<D;i++){
        const old=m.focus[i];
        focus[i]=old+Math.fround(rate*Math.fround(raw[i]-old));
      }
      const x=id===REF?m.focus.slice():raw;
      const first=local(x,m.prev),h2=local(first,m.first);
      const cells=new Float32Array(total),totals=new Float32Array(2*D),mass=new Float32Array(2);
      const writes=new Float32Array(S),reads=new Float32Array(S);
      const logits=project(h2,p.head,p.headBias);
      cells.set(m.cells.subarray(0,total-page),page);
      cells.set(m.cells.subarray(0,page));
      if(content(id)){
        const scores=project(x,p.attention);
        for(let row=0;row<2;row++){
          const a=Math.fround(Math.exp(scores[row]));
          mass[row]=m.mass[row]+a;
          for(let i=0;i<D;i++){
            const j=row*D+i;
            totals[j]=m.totals[j]+Math.fround(a*x[i]);
          }
        }
      }else if(id===2||id===3){
        const pool=row=>{
          const vector=new Float32Array(D),den=Math.fround(m.mass[row]+1e-8);
          for(let i=0;i<D;i++)vector[i]=m.totals[row*D+i]/den;
          return vector;
        };
        const gates=project(pool(0),p.route,p.routeBias);
        if(id===2){
          const value=pool(1);
          for(let s=0;s<S;s++){
            writes[s]=1/(1+Math.exp(-gates[s]));
            for(let i=0;i<D;i++){
              const j=s*D+i,old=m.cells[j];
              cells[j]=old+writes[s]*(value[i]-old);
            }
          }
        }else{
          const peak=Math.max(...gates),value=new Float32Array(D);
          let sum=0;
          for(let s=0;s<S;s++){
            reads[s]=Math.exp(gates[s]-peak);
            sum+=reads[s];
          }
          for(let s=0;s<S;s++){
            reads[s]/=sum;
            for(let i=0;i<D;i++)value[i]+=reads[s]*cells[total-page+s*D+i];
          }
          const memory=project(value,p.emb);
          for(let j=0;j<V;j++)logits[j]+=memory[j];
        }
      }
      return {logits,reads,writes,cells,prev:x,first,totals,mass,focus};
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
  function blank(cells,prev,first,totals=new Float32Array(2*D),mass=new Float32Array(2),focus=new Float32Array(D)){
    revision++;
    Object.assign(m,{cells,prev,first,totals,mass,focus,logits:new Float32Array(V),
      writes:new Float32Array(S),reads:new Float32Array(S)});
  }
  const m={
    reset(){blank(new Float32Array(total),new Float32Array(D),new Float32Array(D))},
    clearContext(){
      revision++;
      m.prev.fill(0);
      m.first.fill(0);
      m.totals.fill(0);
      m.mass.fill(0);
      m.focus.fill(0);
    },
    async step(id){
      if(disposed)throw new Error('Model disposed');
      if(!Number.isInteger(id)||id<0||id>=V)throw new RangeError('Invalid token');
      const before=revision;
      const next=await engine.run(id,m);
      if(before===revision)Object.assign(m,next);
      return m.logits;
    },
    snapshot(){return {cells:Array.from(m.cells),prev:Array.from(m.prev),first:Array.from(m.first),
      totals:Array.from(m.totals),mass:Array.from(m.mass),focus:Array.from(m.focus)}},
    restore(snapshot){
      // Storage between visits contains only persistent cells and blank context.
      const short=snapshot?.totals===undefined&&snapshot?.mass===undefined&&snapshot?.focus===undefined;
      const mass=short?undefined:restorePart(snapshot?.mass,2);
      if(mass?.some(x=>x<0))throw new Error('Invalid attention mass');
      blank(restorePart(snapshot?.cells,total),restorePart(snapshot?.prev,D),restorePart(snapshot?.first,D),
        short?undefined:restorePart(snapshot?.totals,2*D),mass,short?undefined:restorePart(snapshot?.focus,D));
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
