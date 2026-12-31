// Opt-in, offline inference only. No reply-ranking head, candidate inputs or labels.
const width=64, buckets=2048, positions=192;
const words=s=>s.toLowerCase().match(/[a-z0-9]+|[^\sa-z0-9]/gu)||[];
const encoder=new TextEncoder();
function token(s){
  let x=2166136261;
  for(const b of encoder.encode(s))x=Math.imul(x^b,16777619)>>>0;
  return 1+x%buckets;
}
// Compact local checkpoint from train.py, little-endian FP32.
export function createSelector(bytes) {
  const reader=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(reader.getUint32(0)!==0x52533031)throw Error('Unknown selector version');
  let at=4;
  function take(length){
    const a=new Float32Array(length);
    for(let i=0;i<length;i++,at+=4){
      a[i]=reader.getFloat32(at,true);
      if(!Number.isFinite(a[i]))throw Error('Invalid selector parameter');
    }
    return a;
  }
  const embeddings=take((buckets+1)*width),pos=take(positions*width),prev=take(width),next=take(width);
  const hidden=take(width*(width*3+4)),bias=take(width),read=take(width),offset=take(1)[0];
  if(at!==reader.byteLength)throw Error('Invalid selector length');
  function encode(sequence){
    const ids=sequence.map(token);
    if(ids.length>positions)throw Error('Selector token window exceeded');
    const result=new Float64Array(width);
    for(let t=0;t<ids.length;t++){
      const left=width*(ids[t-1]||0),right=width*(ids[t+1]||0),cur=width*ids[t];
      for(let i=0;i<width;i++){
        result[i]+=Math.tanh(embeddings[cur+i]+pos[t*width+i]+
          prev[i]*embeddings[left+i]+next[i]*embeddings[right+i]);
      }
    }
    for(let i=0;i<width;i++)result[i]/=Math.sqrt(ids.length);
    return result;
  }
  return function scores(question, history){
    const q=words(question),vocab=new Set(q),query=encode(['<q>',...q]);
    function score(turn,meta){
      const features=[...turn,...query,...turn.map((x,i)=>x*query[i]),...meta];
      let result=offset;
      for(let i=0;i<width;i++){
        let z=bias[i];
        for(let j=0;j<features.length;j++)z+=hidden[i*features.length+j]*features[j];
        result+=read[i]*Math.tanh(z);
      }
      return result;
    }
    return [score(encode(['<none>']),[0,0,0,1]),...history.map(({user,assistant},i)=>{
      const u=words(user),n=history.length;
      const turn=encode(['<user>',...u,'<answer>',...words(assistant),'<end>']);
      return score(turn,[(i+1)/n,(n-i-1)/12,new Set(u.filter(x=>vocab.has(x))).size/Math.max(1,vocab.size),0]);
    })];
  };
}

export function fitTurns(indices,costs,cap){
  const selected=[];
  for(const i of indices){
    if(costs[i]<=cap){
      selected.push(i);
      cap-=costs[i];
    }
  }
  return selected.sort((a,b)=>a-b);
}
export function select(scores,costs,cap){
  const cutoff=(Math.max(...scores)+scores[0])/2;
  const order=costs.map((_,i)=>i).filter(i=>scores[i+1]>cutoff)
    .sort((a,b)=>scores[b+1]-scores[a+1]||b-a);
  return fitTurns(order,costs,cap);
}
