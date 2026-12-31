// All computation is local. This module does not read or change stored facts.
import {config as c,weights,approved,context} from './weights.mjs';
import {features,words} from './features.mjs';
const {encoder:D,hidden:H,embedding:E}=c;
export const params=c.parameters[0]+c.parameters[1];
const lex=new Set(c.lex);
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function unpack([scale,data]){
  const values=new Float32Array(Math.floor(data.replace(/=+$/,'').length*6/8));
  let n=0,acc=0,i=0;
  for(const byte of data){
    if(byte==='=')break;
    acc=(acc<<6)|alphabet.indexOf(byte);
    n+=6;
    if(n>=8){n-=8;const v=acc>>n & 255;values[i++]=(v>127?v-256:v)*scale}
  }
  return values;
}
const projection=unpack(weights.encoder['project.weight']);
const head=unpack(weights.encoder['head.weight']);
const table=unpack(weights.decoder['table.weight']);
const wx=unpack(weights.decoder['gru.weight_ih_l0']), wh=unpack(weights.decoder['gru.weight_hh_l0']);
const bx=unpack(weights.decoder['gru.bias_ih_l0']), bh=unpack(weights.decoder['gru.bias_hh_l0']);
const decoder=unpack(weights.decoder['out.weight']), bias=unpack(weights.decoder['out.bias']);
const tokenize=text=>typeof text==='string'?words(text.slice(0,480)).slice(0,60):[];
export function project(input){
  const z=new Array(D).fill(0);
  for(const [offset,x] of input)for(let i=0;i<D;i++)z[i]+=projection[i*c.width+offset]*x;
  const scale=Math.hypot(...z)||1;
  return z.map(x=>x/scale);
}
export function encode(text){return project(features(tokenize(text)))}
function probabilities(logits){
  const peak=Math.max(...logits);
  let total=0;
  for(let i=0;i<logits.length;i++)total+=(logits[i]=Math.exp(logits[i]-peak));
  for(let i=0;i<logits.length;i++)logits[i]/=total;
  return logits;
}
export function classify(z){
  const logits=new Array(c.classes.length);
  for(let i=0,j=0;i<logits.length;i++){
    let sum=0,norm=0;
    for(let k=0;k<D;k++){
      const weight=head[j++];
      norm+=weight*weight;
      sum+=weight*z[k];
    }
    logits[i]=c.scale*sum/Math.sqrt(norm);
  }
  const cosine=Math.max(...logits)/c.scale;
  const probs=probabilities(logits);
  const confidence=Math.max(...probs);
  return {predicted:c.classes[probs.indexOf(confidence)],confidence,cosine,probs};
}
const sigmoid=x=>1/(1+Math.exp(-x));
export function decode(kind,seed=1){
  const id=c.kinds.indexOf(kind);
  if(id<0)throw RangeError('Unknown conversational response type.');
  const state=new Float64Array(H),h=new Float64Array(3*H),x=new Float64Array(3*H);
  const p=new Float64Array(c.vocab.length);
  let point=((Math.imul(seed,2654435761)>>>0)+.5)/4294967296;
  let prev=c.vocab.length+id;
  const tokens=[],scores=[];
  for(let step=0;step<c.limit;step++){
    for(let i=0;i<3*H;i++){
      let a=bx[i],b=bh[i];
      for(let j=0;j<E;j++)a+=wx[i*E+j]*table[prev*E+j];
      for(let j=0;j<H;j++)b+=wh[i*H+j]*state[j];
      x[i]=a;h[i]=b;
    }
    for(let i=0;i<H;i++){
      const r=sigmoid(x[i]+h[i]), u=sigmoid(x[H+i]+h[H+i]);
      const cand=Math.tanh(x[2*H+i]+r*h[2*H+i]);
      state[i]=u*state[i]+(1-u)*cand;
    }
    for(let i=0,j=0;i<p.length;i++){
      let a=bias[i];
      for(let k=0;k<H;k++)a+=decoder[j++]*state[k];
      p[i]=a/c.temp;
    }
    probabilities(p);
    let k=0;
    while(k<p.length-1&&point>=p[k])point-=p[k++];
    point/=p[k]; prev=k;
    tokens.push(c.vocab[k]);scores.push(p[k]);
    if(c.vocab[k]==='<end>')break;
  }
  return {tokens,scores};
}

function nextIntent(base,last,input){
  const earlier=last?.intent;
  if(!c.kinds.includes(earlier))return base;
  if(earlier==='riddle'&&input.join(' ')==='i dont know')return 'riddleAnswer';
  if(base==='yes'&&earlier==='laugh'&&/riddle/i.test(last.reply||''))return 'riddle';
  return context[base]?.[earlier]||base;
}
export function chat(text,history=[],seed=1){
  const input=tokenize(text);
  const {predicted,confidence,cosine}=classify(project(features(input)));
  const coverage=input.filter(t=>lex.has(t)).length/(input.length||1);
  const accepted=typeof text==='string'&&text.length<=480&&coverage>=.32&&confidence>=.43&&cosine>=.22;
  const base=accepted?predicted:'fallback';
  const last=Array.isArray(history)?history.at(-1):null;
  const intent=nextIntent(base,last,input);
  const first=Number.isSafeInteger(seed)?seed:1;
  const options=approved[intent];
  let response,generated=false,sample,attempts=0;
  // Up to three whole-sentence proposals. The model never sees a permitted
  // prefix or an answer key. Reject incomplete, unapproved and repeated text.
  for(let i=0;i<3;i++){
    attempts++;
    sample=decode(intent,first+i);
    const candidate=sample.tokens.slice(0,-1).join(' ');
    if(sample.tokens.at(-1)==='<end>'&&options.includes(candidate)&&
        !(options.length>1&&candidate===last?.reply)){
      response=candidate;generated=true;break;
    }
  }
  if(!generated)response=options.find(x=>x!==last?.reply)||options[0];
  return {text:response,intent,confidence,generated,tokens:sample.tokens,scores:sample.scores,
    attempts,predicted,base,contextUsed:intent!==base,coverage,cosine};
}
