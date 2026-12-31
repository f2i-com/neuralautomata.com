import {engine,ages,wound,clone,shift} from './pair.mjs';

export async function create(runtime=null){
  const core=await engine(runtime);
  let base,settings,tick,hit;
  async function reset({seed=3,loss=50,pattern='scatter',story=0}={}){
    settings={seed,loss,pattern,story};
    base=await core.story(story);
    tick=0;hit=false;
  }
  async function view(){
    const {seed,loss,pattern}=settings;
    const {person,names,prior,values,banks}=base;
    const latest=values[person];
    async function branch(n){
      const s=clone(base);
      for(let i=0;i<n;i++)shift(s);
      if(hit)wound(s,loss,seed,pattern);
      const raw=await core.read(s,person,1,'original');
      const safe=await core.read(s,person,1,'protected');
      const age=ages(s,raw.bank);
      const outcome=raw.word===latest?'latest':raw.word===prior?'stale':'other';
      return {raw:raw.word,score:raw.prob,answer:safe.word,age,outcome,bank:raw.bank,
        copies:age.filter(x=>x==='current').length,holes:safe.remaining};
    }
    return {...settings,hit,tick,name:names[person],prior,latest,awake:await branch(0),sleep:await branch(tick)};
  }
  return {reset,view,step(){if(!hit)tick=Math.min(4,tick+1)},
    act(action){if(action==='sleep')tick=4;if(action==='damage')hit=true;if(action==='restore')hit=false},
    dispose:core.dispose};
}
