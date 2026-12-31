import {runtime} from './runtime.mjs';

// A pinned core holds the initial scaffold. All other sites see just their
// current bit and the count of living neighbours in a 3x3x3 neighbourhood.
export async function prepareLattice(N,W,offsets){
  const zipp = await runtime();
  const nodes=[];
  function op(op,props){
    const id=nodes.length;
    nodes.push({id,op,...props});
    return id;
  }
  const input=(shape,data)=>op('input',data?{shape,data}:{shape});
  const scalar=x=>input([1],[x]);
  const bin=(opName,a,b)=>op(opName,{a,b});
  const K=N**3;
  const gather=new Float32Array(K*26), centres=new Float32Array(K);
  let i=0;
  for(let x=4;x<W-4;x++)for(let y=4;y<W-4;y++)for(let z=4;z<W-4;z++){
    const p=(x*W+y)*W+z;
    centres[i]=p;
    for(let j=0;j<26;j++)gather[i*26+j]=p+offsets[j];
    i++;
  }
  const board=input([W**3,1]),fixed=input([W**3,1]);
  const select=(a,b)=>op('index_select',{a,b,axis:0});
  const ids=input([K],centres);
  const around=select(board,input([K*26],gather));
  const neighbours=op('reshape',{a:around,shape:[K,26]});
  const count=bin('matmul',neighbours,input([26,1],new Float32Array(26).fill(1)));
  const survives=bin('mul',bin('ge',count,scalar(10)),bin('le',count,scalar(21)));
  const born=[12,14,16].map(x=>bin('eq',count,scalar(x))).reduce((a,b)=>bin('add',a,b));
  const result=op('where',{c:select(board,ids),a:survives,b:born});
  const id=bin('maximum',select(fixed,ids),result);
  const session=await zipp.prepare({version:4,nodes,outputs:[{name:'cells',id}]});
  return async(life,core)=>{
    const {outputs}=await session.run({inputs:{[board]:life,[fixed]:core}});
    const next=outputs.cells.data;
    for(let i=0;i<K;i++)life[centres[i]]=next[i];
  };
}
