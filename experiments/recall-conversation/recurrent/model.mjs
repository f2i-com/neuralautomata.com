// Whole-sentence boundaries are supplied by the formatter. All attention
// weights and generated words, including the value slot, are predictions.
import {config as c,weights} from './weights.mjs';
export const params=c.parameters;
const {hidden:H,dim:D,attention:A,vocab,forms}=c;
const index=new Map(vocab.map((s,i)=>[s,i]));
const F=H+D;
const w=Object.fromEntries(Object.entries(weights).map(([k,a])=>[k,new Float32Array(a)]));
const embed=w['emb.weight'];
const sigmoid=x=>1/(1+Math.exp(-x));
function affine(x,weight,bias,target){
  const n=x.length;
  const y=target||new Float64Array(bias.length);
  for(let i=0,j=0;i<y.length;i++){
    let v=bias[i];
    for(let d=0;d<n;d++)v+=weight[j++]*x[d];
    y[i]=v;
  }
  return y;
}
function linear(x,key){
  return affine(x,w[key+'.weight'],w[key+'.bias']);
}
// The input-to-gate projection of a word is context independent.
const inputs=vocab.map((_,i)=>affine(embed.subarray(i*D,i*D+D),w['gru.weight_ih_l0'],w['gru.bias_ih_l0']));
const hh=w['gru.weight_hh_l0'], bh=w['gru.bias_hh_l0'];

export function generate(prompt,ends){
  const state=new Float64Array(H), h=new Float64Array(3*H);
  function advance(id){
    const x=inputs[id];
    affine(state,hh,bh,h);
    for(let i=0;i<H;i++){
      const r=sigmoid(h[i]+x[i]), z=sigmoid(h[i+H]+x[i+H]);
      const n=Math.tanh(x[i+2*H]+r*h[i+2*H]);
      state[i]=n+(state[i]-n)*z;
    }
  }
  const sentences=[];
  let row=new Float64Array(F);
  for(let i=0;i<prompt.length;i++){
    const id=index.get(prompt[i]);
    if(id===undefined)throw Error('Unrecognised input token');
    advance(id);
    for(let j=0;j<D;j++)row[H+j]+=embed[id*D+j];
    if(i===ends[sentences.length]){
      row.set(state);
      sentences.push(row);
      row=new Float64Array(F);
    }
  }
  const query=sentences.at(-1);
  const q=linear(query,'q');
  const logits=sentences.map(s=>{
    const k=linear(s,'k');
    let dot=0;
    for(let i=0;i<A;i++)dot+=k[i]*q[i];
    return dot/Math.sqrt(A);
  });
  const peak=Math.max(...logits);
  const mass=logits.reduce((s,x)=>s+Math.exp(x-peak),0);
  const attention=logits.map(x=>Math.exp(x-peak)/mass);
  const joint=new Float64Array(2*F);
  joint.set(query);
  for(let i=0;i<sentences.length;i++){
    for(let j=0;j<F;j++)joint[j+F]+=sentences[i][j]*attention[i];
  }
  const context=linear(joint,'ctx');
  const tokens=[],scores=[];
  for(let step=0;step<c.limit;step++){
    const x=linear(state,'step');
    for(let j=0;j<H;j++)x[j]=Math.tanh(x[j]+context[j]);
    const p=linear(x,'out');
    let best=0,total=0;
    for(let j=1;j<p.length;j++)if(p[j]>p[best])best=j;
    for(let j=0;j<p.length;j++)total+=Math.exp(p[j]-p[best]);
    const word=vocab[best];
    tokens.push(word);scores.push(1/total);
    if(word==='<end>')break;
    advance(best);
  }
  return {tokens,scores,attention};
}

const canonical=s=>s.normalize('NFC').trim().toLowerCase();
function slot(table,kind,text) {
  if(typeof text!=='string'||!text.trim())throw TypeError('The model needs nonempty strings.');
  const key=canonical(text);
  let i=table.findIndex(name=>canonical(name)===key);
  if(i<0)i=table.push(text)-1;
  return '@'+kind+i;
}
function field(text){
  const key=canonical(text);
  if(!c.relations.includes(key))throw RangeError('Unknown relation');
  return key;
}
function format({story,subject,relation,record=null,wording=0}){
  if(!Array.isArray(story)||![0,1,2].includes(wording))throw TypeError('Expected a story array and wording 0, 1 or 2.');
  const kept=story.slice(-12);
  const subjects=[],values=[],prompt=[],ends=[];
  function sentence(marker,t){
    const question=marker==='<ask>';
    const S=slot(subjects,'s',t.subject),R=field(t.relation);
    const V=question?'':slot(values,'v',t.value);
    const style=question?forms.question:forms.statement;
    prompt.push(marker,...style[wording].replace('S',S).replace('R',R).replace('V',V).split(' '));
    ends.push(prompt.length-1);
  }
  for(const event of kept)sentence('<story>',event);
  if(record!==null)sentence('<record>',record);
  sentence('<ask>',{subject,relation});
  prompt.push('<answer>');
  return {prompt,ends,slots:{subjects,values},kept:kept.length};
}

// Detokenise only. No cross-check against the requested subject, field or
// record is performed here. Missing slots remain visible to the evaluator.
export function answer(args){
  const input=format(args);
  const {tokens,scores,attention}=generate(input.prompt,input.ends);
  let text='',value=null;
  for(const word of tokens){
    if(word==='<end>')break;
    let piece=word;
    if(word.startsWith('@s'))piece=input.slots.subjects[Number(word.slice(2))]??word;
    if(word.startsWith('@v')){
      const copy=input.slots.values[Number(word.slice(2))]??null;
      if(value===null)value=copy;
      piece=copy??word;
    }
    if(word==="'s")piece='’s';
    if(word==="don't")piece='don’t';
    if(text&&word!=='.'&&word!==','&&word!==':'&&word!=='?'&&word!=="'s")text+=' ';
    text+=piece;
  }
  return {...input,text,value,tokens,scores,attention};
}
