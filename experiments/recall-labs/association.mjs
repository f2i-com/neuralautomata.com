import {recall} from '../conversation/model.mjs';
import {vocab} from '../conversation/weights.mjs';
import {parse} from '../conversation/lexicon.mjs';
import {applyTurn,newLexicon} from '../conversation/turns.mjs';
import {createLedger,copyLedger,invalidate,protectedTurn} from '../discourse/protect.mjs';
import {index,fraction,steps,random,shuffle,graph,bind,record,cut,edges,spread,rank} from './association-graph.mjs';

export const names=Object.freeze(['Mira','Theo','Ari','Lena','Jude','Kai','Nora','Leo']);
const values=['plums','pottery','jazz','origami','kiwi fruit','sailing','green tea','moonlight'];
const examples={
  chain:[[0,1],[1,2],[4,5],[5,6]],
  cycle:[[0,1],[1,2],[2,4],[4,0],[5,6]],
  hub:[[0,1],[2,1],[3,1],[4,1],[5,1],[6,1],[4,5]]
};
function options(o,base={}){
  return {cue:index(o.cue??base.cue??0),hops:steps(o.hops??base.hops??2),
    alpha:fraction(o.alpha??base.alpha??.35),decay:fraction(o.decay??base.decay??1)};
}
const safeSeed=v=>{
  const seed=Number(v);
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw RangeError('Choose a seed from 0 to 4294967295.');
  return seed;
};

export async function create(runtime=null){
  const model=await recall(runtime);
  let state,closed=false,queue=Promise.resolve();
  // Keep one graph request in flight at a time, even when a visitor clicks
  // several buttons during a model read.
  const run=fn=>(queue=queue.catch(()=>{}).then(async()=>{
    if(closed)throw Error('Association lab closed.');
    return fn();
  }));
  async function reset(o={}){
    const preset=o.preset??'chain',seed=safeSeed(o.seed??1);
    if(!Object.hasOwn(examples,preset))throw Error('Choose a known network.');
    const network=graph(),mask=new Uint8Array(320),ledger=createLedger(64);
    const config=options(o);
    const lex=newLexicon({names,values,topics:['preference']});
    const teaching=shuffle(values,random(seed));
    const before=model.snapshot();
    try{
      model.reset();
      for(const [i,name] of names.entries()){
        const [turn]=parse(name+' likes '+teaching[i]+'.',lex,vocab).turns;
        const r=await protectedTurn(applyTurn,model,turn,lex,!i,mask,false,ledger,i+1,true);
        if(network.banks.includes(r.bank))throw Error('Two addresses collided.');
        bind(network,i,r.bank);
      }
      model.clearContext();
      for(const episode of examples[preset])record(network,episode.map(id=>network.banks[id]),config.decay);
      state={seed,preset,network,mask,ledger,lex,config,status:names.map(()=>'active'),
        episodes:examples[preset].length,inspected:null,action:''};
    }catch(e){model.restore(before);throw e}
  }
  async function act(action,o={}){
    if(!state)await reset(o);
    const s=state,network=s.network,config=options(o,s.config);
    let inspected=null,message='';
    if(action==='add'||action==='cut'){
      const a=index(o.a??1),b=index(o.b??2);
      if(a===b)message='Choose two different people. The links stayed the same.';
      else if(action==='cut'){
        const had=network.weights[a*8+b]>0;
        cut(network,a,b);
        message=had?'Removed the link between '+names[a]+' and '+names[b]+'.':'Those people had no direct link.';
      }else if(s.status[a]!=='active'||s.status[b]!=='active'){
        message='Both people need active memories to record a new encounter.';
      }else{
        record(network,[network.banks[a],network.banks[b]],config.decay);
        s.episodes++;
        message='Recorded an encounter between '+names[a]+' and '+names[b]+'.';
      }
    }else if(action==='inspect')inspected=index(o.inspect??1);
    else if(action==='status'){
      const id=index(o.inspect??1),status=o.status??'active';
      if(!['active','expired','disputed','missing'].includes(status))throw Error('Unknown memory status.');
      s.status[id]=status;
      message=names[id]+' is now '+status+'.';
    }else if(action!=='set')throw Error('Unknown association action.');
    s.inspected=inspected;s.config=config;s.action=message;
  }
  async function view(){
    if(!state)await reset();
    const {network,config,seed,preset,status,inspected,episodes,lex,action}=state;
    const {cue,hops,alpha}=config;
    const available=status.map(x=>x==='active');
    const scores=spread(network,cue,hops,alpha,available);
    const people=names.map((name,id)=>({id,name,status:status[id],score:scores[id]}));
    const before=model.snapshot();
    const holes=state.mask.slice(),ledger=copyLedger(state.ledger);
    try{
      // A reversible lesion on the temporary copy. Inactive claims never
      // participate in propagation. Only missing claims lose their vectors.
      for(const [id,condition] of status.entries())if(condition==='missing'){
        for(let i=network.banks[id];i<320;i+=64){
          holes[i]=1;model.cells.fill(0,i*48,(i+1)*48);
        }
      }
      invalidate(ledger,holes);
      const read=async id=>{
        const output={...people[id],word:'Unavailable'};
        if(status[id]==='expired'||status[id]==='disputed')return output;
        const [turn]=parse('What does '+names[id]+' like?',lex,vocab).turns;
        const r=await protectedTurn(applyTurn,model,turn,lex,false,holes,false,ledger);
        model.focus.set(before.focus);
        if(!r.unavailable&&!r.needsRepair&&r.bank===network.banks[id]&&lex.values.includes(r.word))
          output.word=r.word;
        return output;
      };
      const direct=await read(cue),suggestions=[];
      if(direct.word!=='Unavailable')for(const id of rank(scores,cue)){
        const item=await read(id);
        if(item.word!=='Unavailable')suggestions.push(item);
      }
      const peek=inspected===null?null:await read(inspected);
      const related=suggestions.length;
      const hint=peek?peek.name+' was read separately. The cue and links stayed the same.':
        direct.word==='Unavailable'?'Choose an active cue to explore its neighbours.':
        !related?alpha===1?'All attention stayed at the cue. Lower the restart fraction.':
          'No related memories surfaced. Try another hop or add an encounter.':
        'The cue led to '+related+' related '+(related===1?'memory':'memories')+'. Each preference comes from its own cells.';
      return {seed,preset,...config,episodes,bytes:network.bytes,people,edges:edges(network),
        direct,suggestions,inspected:peek,note:(action?action+' ':'')+hint};
    }finally{model.restore(before)}
  }
  return {reset:o=>run(()=>reset(o)),act:(a,o)=>run(()=>act(a,o)),view:()=>run(view),
    dispose(){if(!closed){closed=true;model.dispose()}}};
}
