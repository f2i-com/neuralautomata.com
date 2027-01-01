// Binary retrieval policy. All inputs are properties of a candidate the
// reader has already validated. No words, class IDs or answers enter the net.
import {lower,terms} from './state.mjs';

export const featureNames=['visible','explicit','competing','interrupted','older','ask','advise',
  'subject','detail','project','contrast','age','size'];
export function features({kind,ref,action,question,state,mentions,dropped,length}){
  const visible=ref.sourceTurn>=dropped;
  const wanted=terms(ref.text),words=new Set(terms(question));
  const explicit=wanted.length>0&&wanted.every(w=>words.has(w));
  const moving=kind==='subject'&&mentions.some(e=>e.sourceTurn>=dropped&&lower(e.text)!==lower(ref.text));
  const older=kind==='subject'&&state.current&&lower(state.current.text)!==lower(ref.text);
  const contrast=/\b(?:back to|before|after|first|original|previous|current|now|again|return|changed|updated|renamed|new name)\b/i.test(question);
  const flags=[visible,explicit,moving,state.interrupted,older,action==='ask',action==='advise',
    kind==='subject',kind==='detail',kind==='project',contrast];
  return [...flags.map(x=>Number(!!x)),Math.min(1,(length-ref.sourceTurn)/12),Math.min(1,wanted.length/12)];
}
export const heuristic=x=>!x[0]||!!(x[2]||x[3]||x[8]||x[9]);
export function predict(model,x){
  const {hidden,output}=model;
  let total=output[hidden.length];
  for(let j=0;j<hidden.length;j++){
    const row=hidden[j];
    let z=row[x.length];
    for(let i=0;i<x.length;i++)z+=row[i]*x[i];
    total+=output[j]*Math.tanh(z);
  }
  return 1/(1+Math.exp(-total));
}
export function decideGate(model,options,example){
  const source=options.gate??'learned';
  if(!['learned','always','never','heuristic'].includes(source))throw Error('Unknown reminder policy.');
  const x=features(example);
  const score=source==='learned'?predict(model,x):null;
  const send=source==='always'||(source==='heuristic'?heuristic(x):source==='learned'&&score>=.5);
  return {source,decision:send?'send':'withhold',score,visible:!!x[0],explicit:!!x[1],competing:!!x[2]};
}
