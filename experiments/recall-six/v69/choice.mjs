import {policy as p} from './policy.mjs';
const vocab=new Map(p.words.map((w,i)=>[w,i]));
export function predict(text){
  const words=text.toLowerCase().replaceAll('’',"'").match(/[a-z]+|[!?]/g)||[];
  const cues=new Set(words);
  let left='^';
  for(const w of [...words,'$']){cues.add(left+' '+w);left=w}
  const rows=[];
  for(const token of cues)if(vocab.has(token))rows.push(p.embed[vocab.get(token)]);
  const norm=Math.sqrt(rows.length)||1, hidden=p.b.map((b,j)=>{
    let s=0;
    for(const row of rows)s+=row[j];
    return Math.tanh((s/norm+b)*1e-5);
  });
  const logits=p.out.map((row,i)=>row.reduce((s,w,j)=>s+w*hidden[j],p.c[i])*1e-5);
  const peak=Math.max(...logits),label=p.labels[logits.indexOf(peak)];
  const confidence=1/logits.reduce((s,v)=>s+Math.exp(v-peak),0);
  const action=['neutral','happy','sad'].includes(label)?'acknowledge':label;
  return {action,label,confidence,features:rows.length,active:false,cue:''};
}
