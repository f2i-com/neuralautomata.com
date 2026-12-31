// ZIPP evaluates both routed proposal fields from the old frontier before
// testing shared capacity, refractory state and the two next frontiers.
export async function makeGraph(runtime,size) {
  const nodes=[];
  function op(op,attrs) {
    const id=nodes.length;
    nodes.push({id,op,...attrs});
    return id;
  }
  const input=n=>op('input',{shape:[n]});
  const scalar=x=>op('input',{shape:[1],data:[x]});
  const bin=(name,a,b)=>op(name,{a,b});
  const zero=scalar(0), one=scalar(1), two=scalar(2);
  const a=input(size+2), b=input(size+2), fromA=input(2*size), fromB=input(2*size);
  const cooldown=input(size), recovery=input(1);
  function propose(signal,indices) {
    const gathered=op('index_select',{a:signal,b:indices,axis:0});
    const pairs=op('reshape',{a:gathered,shape:[size,2]});
    return bin('gt',op('sum',{a:pairs,axis:1}),zero);
  }
  const x=propose(a,fromA), y=propose(b,fromB);
  const unique=bin('eq',bin('add',x,y),one);
  const accept=bin('mul',unique,bin('eq',cooldown,zero));
  const nextA=bin('mul',x,accept), nextB=bin('mul',y,accept);
  const loss=bin('mul',bin('sub',one,accept),bin('add',x,bin('mul',two,y)));
  const decay=bin('maximum',zero,bin('sub',cooldown,one));
  const nextCooldown=op('where',{c:accept,a:recovery,b:decay});
  const outputs=Object.entries({nextA,nextB,nextCooldown,loss}).map(([name,id])=>({name,id}));
  const session=await runtime.prepare({version:4,nodes,outputs});
  return {
    async run(fields) {
      const {outputs}=await session.run({inputs:{
        [a]:fields.a,[b]:fields.b,[fromA]:fields.fromA,[fromB]:fields.fromB,
        [cooldown]:fields.cooldown,[recovery]:[fields.recovery]
      }});
      return {nextA:outputs.nextA.data,nextB:outputs.nextB.data,
        nextCooldown:outputs.nextCooldown.data,loss:outputs.loss.data};
    },
    dispose:()=>session.dispose()
  };
}
