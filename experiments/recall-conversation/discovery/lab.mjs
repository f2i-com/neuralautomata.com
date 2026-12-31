import {learner,check,createScorer} from './learner.mjs';

const copy=x=>JSON.parse(JSON.stringify(x));
// Only the active cue is revealed until the user advances. There are
// no activity categories or named relationships in any of these records.
const story=[
  ['Mira','Leo','cello','bow','tune'],
  ['Nia','Kai','easel','brush','paint'],
  ['Eva','Kai','roller','ink','print'],
  ['Mira','Finn','paper','roller','print'],
  ['Nia','Finn','violin','bow','tune'],
  ['Eva','Leo','canvas','easel','paint'],
  ['Mira','Leo','bow','metronome','tune'],
  ['Nia','Kai','palette','brush','paint'],
  ['Eva','Kai','paper','press','print'],
  ['Mira','Finn','ink','press','print'],
  ['Nia','Finn','violin','cello','tune'],
  ['Eva','Leo','canvas','palette','paint'],
  ['Mira','Leo','cello','metronome','tune'],
  ['Mira','Kai','bow','violin','tune'],
  ['Mira','Kai','violin','metronome','tune'],
  ['Mira','Kai','metronome','cello','tune'],
  ['Mira','Finn','roller','press','print'],
  ['Nia','Kai','brush','palette','paint'],
  ['Eva','Kai','press','ink','print'],
  ['Eva','Leo','easel','brush','paint'],
  ['Nia','Leo','violin','bow','tune'],
  ['Nia','Finn','cello','bow','tune'],
  ['Nia','Finn','metronome','cello','tune'],
  ['Eva','Leo','sponge','palette','paint'],
  ['Eva','Leo','sponge','easel','paint'],
  ['Mira','Kai','cello','bow','tune'],
  ['Mira','Finn','paper','ink','print'],
  ['Eva','Kai','ink','paper','print'],
  ['Nia','Kai','canvas','brush','paint'],
  ['Nia','Leo','easel','palette','paint'],
  ['Nia','Leo','brush','sponge','paint'],
  ['Nia','Leo','palette','canvas','paint'],
  ['Mira','Finn','press','roller','print'],
  ['Mira','Kai','metronome','violin','tune'],
  ['Eva','Kai','roller','paper','print'],
  ['Eva','Leo','canvas','easel','paint']
].map(([person,partner,...features],i)=>({id:i+1,person,partner,features}));
const total=story.length;
function validate(x){
  if(typeof x!=='string'||!x.trim()||x.length>48||/[\x00-\x1f\x7f]/.test(x))
    throw Error('Use a short name or observation.');
  return x.normalize('NFC').trim().replace(/\s+/g,' ');
}
function edit(e,patch){
  const next={...e};
  if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||
     Object.keys(patch).some(k=>!['person','partner','features'].includes(k)))
    throw Error('Change a person, a partner or the three features.');
  if('person' in patch)next.person=validate(patch.person);
  if('partner' in patch)next.partner=validate(patch.partner);
  if(next.person.toLowerCase()===next.partner.toLowerCase())throw Error('Choose two different people.');
  if('features' in patch){
    if(!Array.isArray(patch.features)||patch.features.length!==3)throw Error('Give two objects and one action.');
    next.features=Array.from(patch.features,validate);
    if(new Set(next.features.map(v=>v.toLowerCase())).size!==3)throw Error('Please give three distinct features.');
  }
  return next;
}

export async function createLab(runtime=null){
  const scorer=await createScorer(runtime);
  let start,log,state,model,busy=false;
  const serial=operation=>async (...args)=>{
    if(busy)throw Error('Wait for the previous visit to finish.');
    busy=true;
    try{return await operation(...args)}finally{busy=false}
  };
  // The log records user interventions in order. Earlier forecasts are
  // evaluated against what was revealed at the time, even after later edits.
  function rebuild(initial,ops){
    if(!Number.isInteger(initial)||initial<0||initial>total||!Array.isArray(ops)||ops.length>512)
      throw Error('Invalid session length.');
    let round=initial,active=story.slice(0,round),last=null;
    const scores={confirmed:0,refuted:0,abstained:0};
    function learn(){
      const m=learner();
      for(const e of active)m.observe(e);
      return m;
    }
    let m=learn();
    for(const op of ops){
      if(op==='next'){
        if(round>=total)throw Error('All visits have been revealed.');
        const e=story[round];
        const prediction={id:e.id,...m.decide(e.person,e.features[0])};
        const concept=m.observe(e);
        active.push(e);
        round++;
        last=check(prediction,{...e,concept});
        scores[last.status]++;
      }else{
        if(!Array.isArray(op)||op.length!==2)throw Error('Invalid edit.');
        const [id,patch]=op,index=active.findIndex(e=>e.id===id);
        if(index<0)throw Error('Choose an observed visit.');
        if(patch===null)active.splice(index,1);
        else active[index]=edit(active[index],patch);
        m=learn();
      }
    }
    return {round,last,scores,m};
  }
  async function commit(initial,ops){
    const {round,last,scores,m}=rebuild(initial,ops);
    const e=story[round];
    const pending=e?{id:e.id,...await m.predict(e.person,e.features[0],scorer)}:null;
    start=initial;log=ops;model=m;
    state={round,total,...m.view(),pending,last,scores};
    return copy(state);
  }
  const reset=(n=12)=>commit(n,[]);
  await reset();
  return {
    snapshot:()=>copy(state),
    reset:serial(reset),
    next:serial(async ()=>{
      if(!state.pending)return copy(state);
      if(log.length>=512)throw Error('Start a fresh session to continue.');
      const round=state.round+1,e=story[round-1],following=story[round];
      const last=check(state.pending,e);
      const scores={...state.scores};
      scores[last.status]++;
      try{
        const concept=model.observe(e);
        const pending=following?{id:following.id,...await model.predict(following.person,following.features[0],scorer)}:null;
        state={round,total,...model.view(),pending,last:{...last,event:{...e,concept}},scores};
        log.push('next');
        return copy(state);
      }catch(error){
        model=rebuild(start,log).m;
        throw error;
      }
    }),
    predict:serial((person,cue)=>model.predict(validate(person),validate(cue),scorer)),
    revise:serial(async (id,patch)=>{
      if(!patch)throw Error('Give a correction or remove the visit.');
      return commit(start,[...log,[id,copy(patch)]]);
    }),
    remove:serial(id=>commit(start,[...log,[id,null]])),
    save:()=>copy({version:1,start,log}),
    load:serial(data=>{
      if(data?.version!==1)throw Error('Unknown discovery session.');
      return commit(data.start,copy(data.log));
    }),
    dispose:()=>scorer?.dispose()
  };
}
