// A word-level, causal feed-forward language model. No pre-trained weights.
// Each training target sees the last three tokens, with start padding.
const K=3,D=6,H=16,START=0,END=1,BOUND=96;
export const example=[
 'Mira paints stars above the river.',
 'Leo sketches birds beside the sea.',
 'Nia paints clouds above the city.',
 'Finn sketches boats beside the lake.',
 'Mira sketches birds beside the river.',
 'Leo paints clouds above the sea.',
 'Nia sketches boats beside the city.',
 'Finn paints stars above the lake.'
].join('\n');
const words=s=>s.normalize('NFC').match(/[\p{L}\p{M}\d]+(?:[’'-][\p{L}\p{M}\d]+)*/gu)||[];
function random(seed){
  let state=seed>>>0||1;
  return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296};
}

export function createNetwork(text,seed=471){
  if(typeof text!=='string'||text.length>2600)throw Error('Use up to 2,600 characters.');
  const vocabulary=['<start>','.'],lookup=new Map(),rows=[];
  const lines=text.split(/[.!?\r\n]+/).map(words).filter(s=>s.length);
  if(lines.length<2)throw Error('Give the model at least two short sentences.');
  for(const line of lines){
    let a=START,b=START,c=START;
    for(const token of line){
      if(token.length>40)throw Error('Use words up to 40 characters long.');
      const w=token.toLowerCase();
      if(!lookup.has(w)){
        lookup.set(w,vocabulary.length);vocabulary.push(token);
      }
      const target=lookup.get(w);
      rows.push([a,b,c,target]);a=b;b=c;c=target;
    }
    rows.push([a,b,c,END]);
  }
  const V=vocabulary.length;
  if(V-2>BOUND || rows.length>288)throw Error('Try a shorter sample. Use up to 96 different words and 288 words and sentence endings in total.');
  const rng=random(seed),order=rows.map((_,i)=>i);
  const init=(n,s)=>Float64Array.from({length:n},()=>s*(2*rng()-1));
  const zeros=n=>new Float64Array(n);
  const E=init(V*D,.3),W=init(K*D*H,.38),b=zeros(H),U=init((V-1)*H,.38),d=zeros(V-1);
  const h=zeros(H),z=zeros(V-1),dh=zeros(H),dx=zeros(K*D);
  const params=[E,W,b,U,d],hist=params.map(t=>zeros(t.length));
  const count=params.reduce((sum,t)=>sum+t.length,0)-1*D; // stop is never used as context
  let epoch=0,step=0;
  function forward(context){
    for(let k=0;k<H;k++){
      let a=b[k],j=k*K*D;
      for(let i=0;i<K;i++){
        const off=context[i]*D;
        for(let e=0;e<D;e++)a+=E[off+e]*W[j++];
      }
      h[k]=Math.tanh(a);
    }
    let max=-Infinity;
    for(let v=0,j=0;v<V-1;v++){
      let a=d[v];
      for(let k=0;k<H;k++)a+=U[j++]*h[k];
      z[v]=a;if(a>max)max=a;
    }
    let sum=0;
    for(let i=0;i<z.length;i++)sum+=(z[i]=Math.exp(z[i]-max));
    for(let i=0;i<z.length;i++)z[i]/=sum;
  }
  function change(p,i,grad){
    hist[p][i]+=grad*grad;
    params[p][i]-=.11*grad/Math.sqrt(.01+hist[p][i]);
  }
  function update(row){
    forward(row);
    dh.fill(0);dx.fill(0);
    for(let v=0,j=0;v<V-1;v++){
      const err=z[v]-(row[K]===v+1?1:0);
      change(4,v,err);
      for(let k=0;k<H;k++){
        dh[k]+=U[j]*err;
        change(3,j++,err*h[k]);
      }
    }
    for(let k=0,j=0;k<H;k++){
      const grad=dh[k]*(1-h[k]*h[k]);
      change(2,k,grad);
      for(let i=0;i<K;i++)for(let e=0;e<D;e++){
        dx[i*D+e]+=grad*W[j];
        change(1,j++,grad*E[row[i]*D+e]);
      }
    }
    // Repeated context tokens share a single embedding and gradient.
    for(let i=0;i<K;i++){
      let last=true;
      for(let q=i+1;q<K;q++)if(row[q]===row[i])last=false;
      if(!last)continue;
      for(let e=0;e<D;e++){
        let grad=dx[i*D+e];
        for(let q=0;q<i;q++)if(row[i]===row[q])grad+=dx[q*D+e];
        change(0,row[i]*D+e,grad);
      }
    }
  }
  function advance(n=16){
    if(!Number.isInteger(n)||n<1||n>2000)throw Error('Use 1 to 2,000 updates per step.');
    for(let i=0;i<n;i++){
      if(!step){
        for(let j=order.length-1;j>0;j--){
          const t=Math.floor(rng()*(j+1)),v=order[j];order[j]=order[t];order[t]=v;
        }
      }
      update(rows[order[step++]]);
      if(step===rows.length){epoch++;step=0}
    }
    return {epoch,step};
  }
  function loss(){
    let sum=0;
    for(const row of rows){forward(row);sum-=Math.log(Math.max(z[row[K]-1],1e-30))}
    return sum/rows.length;
  }
  function prefixIds(line){
    const parts=words(line);
    if(parts.length>8)throw Error('Use up to eight starting words.');
    return parts.map(w=>{
      const id=lookup.get(w.toLowerCase());
      if(id===undefined)throw Error('“'+w+'” is outside the training text. Try a word from the sample.');
      return id;
    });
  }
  function next(ids){
    const context=[START,START,START,...ids].slice(-K);forward(context);
    return Array.from(z,(p,i)=>({word:vocabulary[i+1],p,id:i+1})).sort((a,b)=>b.p-a.p||a.id-b.id);
  }
  function generate(prefix='',sample=1,temperature=.8){
    const ids=prefixIds(prefix),r=random(Math.imul(sample+1,1597334677));
    if(!Number.isFinite(temperature)||temperature<0||temperature>2)throw Error('Use a temperature between 0 and 2.');
    const chosen=[];
    for(let t=0;t<22;t++){
      const options=next(ids);
      const entry={options:options.slice(0,3)};
      let winner=options[0];
      if(temperature>0){
        const probs=options.map(item=>Math.pow(item.p/options[0].p,1/temperature));
        let point=r()*probs.reduce((a,b)=>a+b,0);
        for(let i=0;i<options.length;i++){if((point-=probs[i])<=0){winner=options[i];break}}
      }
      chosen.push({...entry,word:winner.word,p:winner.p});
      if(winner.id===END)break;
      ids.push(winner.id);
    }
    const body=ids.map(id=>vocabulary[id]).join(' ');
    const text=body?body[0].toUpperCase()+body.slice(1)+(chosen.at(-1).word==='.'?'.':'…'):'';
    const repeated=lines.some(parts=>parts.join(' ').toLowerCase()===body.toLowerCase());
    return {text,repeated,chosen};
  }
  // Reconstruct the last word of each training line from exactly the context
  // the model can read. Equal contexts may have conflicting targets.
  function endings(){
    const items=lines.map(line=>{
      const context=line.slice(0,-1).slice(-K).map(t=>lookup.get(t.toLowerCase()));
      const expected=lookup.get(line.at(-1).toLowerCase());
      const best=next(context)[0];
      return {cue:context.map(id=>vocabulary[id]).join(' '),expected:vocabulary[expected],
        predicted:best.word,correct:expected===best.id};
    });
    return items.map(item=>({...item,ambiguous:items.some(x=>x.cue===item.cue&&x.expected!==item.expected)}));
  }
  return {advance,loss,generate,endings,predict:prefix=>next(prefixIds(prefix)),get epoch(){return epoch},
    size:rows.length,vocabulary:V-2,parameters:count,seed};
}
