import {engine,shift} from './pair.mjs';
const fraction=n=>Number.isFinite(n)&&n>=0&&n<=1;
export function strength(s,t,h){
  if(!fraction(s)||!Number.isFinite(h)||h<=0||!Number.isInteger(t)||t<0)throw Error('Invalid decay');
  return s*2**(-t/h);
}
export function boost(s,r){
  if(!fraction(s)||!fraction(r))throw Error('Invalid rehearsal');
  return s+r*(1-s);
}
export async function create(runtime=null){
  const core=await engine(runtime);
  let base,opts,tick,events,values,anchor,tracked,other,edits;
  function start(){
    tick=0;anchor=0;values=[1];events=[];edits=0;
  }
  async function reset({half=16,rate=.5,threshold=.2,target=0,mode='scale',story=0}={}){
    if(![0,1].includes(target)||!fraction(rate)||!fraction(threshold)||!['scale','threshold','fixed'].includes(mode))throw Error('Invalid controls');
    strength(1,0,half);
    opts={half,rate,threshold,target,mode,story};
    tracked=(story+target)%8;other=(story+1-target)%8;
    base=await core.story(story,false);
    start();
  }
  function step(){
    if(tick>=128)return;
    values.push(opts.mode==='fixed'?1:strength(values[anchor],tick+1-anchor,opts.half));tick++;
  }
  async function act(action){
    if(action==='rehearse'){
      if(!base.g.current[base.banks[tracked]])return;
      values[tick]=boost(values[tick],opts.rate);
      anchor=tick;events.push(tick);
    }else if(action==='sleep'){
      for(let i=0;i<4;i++)shift(base);
    }else if(action==='correct'){
      // Start a new trace for just this bank. Keep the other person's age.
      await core.correct(base,tracked,edits%2?'dates':'plums');
      edits++;anchor=tick;values[tick]=1;
    }else if(action==='clear'){base=null;start()}
  }
  async function view(){
    if(!base)throw Error('Memory cleared');
    const a=values[tick],b=opts.mode==='fixed'?1:strength(1,tick,opts.half);
    async function probe(person,s){
      const original=await core.read(base,person);
      const answer=opts.mode==='scale'?await core.read(base,person,s):original;
      const hidden=s<opts.threshold;
      return {name:base.names[person],value:base.values[person],actual:answer.word,score:answer.prob,
        direct:original.word,strength:s,word:hidden?'Withheld':answer.word,hidden};
    }
    return {...opts,tick,events:events.slice(),edits,values:values.slice(),
      a:await probe(tracked,a),b:await probe(other,b)};
  }
  return {reset,act,step,view,dispose:core.dispose};
}
