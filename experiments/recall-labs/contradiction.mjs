// Two bounded candidate slots per person. All writes and reads use Recall
// 4's preference topic and learned addressing. This lab owns no browser save.
import {recall} from '../conversation/model.mjs';
import {newLexicon,applyTurn} from '../conversation/turns.mjs';
import {vocab} from '../conversation/weights.mjs';
import {parse} from '../conversation/lexicon.mjs';
import {protectedTurn,createLedger,repairCurrent} from '../discourse/protect.mjs';
import {empty,accept,decide} from './contradiction-policy.mjs';
import {fit} from './contradiction-weights.mjs';

const D=48,N=64,rows=5;
const rates=new Map([['zoe',.75],['sam',.75],['kai',.95],['liv',.5]]);
const spelling=(v,label)=>{
  if(typeof v!=='string'||!v.trim()||v.trim().length>48||
     !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '-]*$/u.test(v.trim()))throw Error('Use a short '+label+' with letters or numbers.');
  return v.trim().normalize('NFC').replace(/ +/g,' ');
};
const blank=()=>({lex:newLexicon(),people:new Map(),person:'Ivy',time:0,revision:0,note:''});
const first={person:'Ivy',source:'Zoe',value:'mint tea',time:1};
const second={person:'Ivy',source:'Sam',value:'apple pie',time:2};

export async function create(runtime=null){
  const model=await recall(runtime);
  let run=blank(),busy=false,disposed=false;
  const mask=()=>new Uint8Array(rows*N);
  function offset(bank,i){return (bank+i*N)*D}
  async function write(turn,lex,revision){
    model.reset();
    const ledger=createLedger(N);
    const {bank}=await protectedTurn(applyTurn,model,turn,lex,true,mask(),false,ledger,revision,true);
    const cells=new Float32Array(rows*D),valid=new Uint8Array(rows);
    for(let i=0;i<rows;i++){
      cells.set(model.cells.subarray(offset(bank,i),offset(bank,i)+D),i*D);
      valid[i]=ledger.valid[bank+i*N];
    }
    model.reset();
    return {bank,cells,valid,revision};
  }
  async function read(slot){
    if(!slot.valid.some(Boolean))return {word:'Unavailable',score:0};
    const holes=mask(),g=createLedger(N);
    const {bank}=slot;
    g.current[bank]=slot.revision;
    model.reset();
    for(let i=0;i<rows;i++){
      const index=bank+i*N;
      g.valid[index]=slot.valid[i];g.revision[index]=slot.revision;
      holes[index]=1-slot.valid[i];
      model.cells.set(slot.cells.subarray(i*D,(i+1)*D),index*D);
    }
    repairCurrent(model.cells,holes,g);
    const turn={kind:'ask',ids:[4,5,12+run.lex.names.indexOf(run.person),80,3]};
    const r=await protectedTurn(applyTurn,model,turn,run.lex,false,holes,false,g);
    model.reset();
    if(r.bank!==bank||r.unavailable||r.word==='Unknown')return {word:'Unavailable',score:0};
    return {word:r.word,score:r.prob};
  }
  async function store(target,opt,kind){
    const person=spelling(opt.person??target.person,'person');
    const value=spelling(opt.value,'preference');
    if(/^(unknown|unavailable|disputed|defer)$/i.test(value))throw Error('Use a different preference label.');
    const time=typeof opt.time==='string'&&/^\d{1,6}$/.test(opt.time)?Number(opt.time):opt.time??target.time+1;
    if(!Number.isSafeInteger(time)||time<0||time>999999)throw Error('Use a whole number from 0 to 999999 for time.');
    const {lex,turns}=parse(person+' likes '+value+'.',target.lex,vocab);
    const turn=turns[0];
    if(turns.length!==1||turn.ref||turn.kind!=='teach'||turn.topic!=='preference'||
       turn.name.toLowerCase()!==person.toLowerCase()||turn.value.toLowerCase()!==value.toLowerCase())
      throw Error('Use one named person and one short preference.');
    const source=kind==='correct'?turn.name:spelling(opt.source,'source');
    if(kind==='report'&&turn.name.toLowerCase()===source.toLowerCase())throw Error('Use a correction for a first-hand change.');
    const p=target.people.get(turn.name)??empty();
    const vector=await write(turn,lex,target.revision+1);
    const entry={...vector,kind,time,source,reliability:kind==='correct'?1:rates.get(source.toLowerCase())??.5};
    // The one-slot baseline accepts every arrival, including stale replays.
    // Copy the arrays so damage never travels between the two experiments.
    target.note=accept(p,entry);
    p.baseline={...entry,cells:entry.cells.slice(),valid:entry.valid.slice()};
    target.people.set(turn.name,p);
    target.lex=lex;target.person=turn.name;
    target.time=Math.max(target.time,time);target.revision++;
  }
  async function update(action,opt){
    if(action==='reset'||action==='conflict'||(action==='correct'&&opt.value===undefined)){
      const fork=blank();
      await store(fork,first,'report');
      if(action!=='reset')await store(fork,second,action==='conflict'?'report':'correct');
      if(!disposed)run=fork;
      return;
    }
    if(action==='replay')return store(run,first,'report');
    if(action==='report'||action==='correct')return store(run,opt,action);
    if(action==='select'){
      const actual=run.lex.names.find(x=>x.toLowerCase()===String(opt.person).toLowerCase());
      if(!actual)throw Error('Select someone with a claim.');
      run.person=actual;run.note='Reading the two slots for '+actual+'.';return;
    }
    if(action==='erase'||action==='damage'){
      const p=run.people.get(run.person);
      const newest=p?.slots.filter(s=>!s.superseded).sort((a,b)=>b.time-a.time||b.revision-a.revision)[0];
      if(!newest||!newest.valid.some(Boolean)){run.note='The latest claim is already unavailable.';return}
      const count=action==='erase'?rows:2;
      for(const slot of [newest,p.baseline]){
        slot.cells.fill(0,0,count*D);slot.valid.fill(0,0,count);
      }
      run.note=action==='erase'?'All five copies of the latest claim are gone. Earlier claims stay in their original roles.':
        'The first two cells are gone. A surviving neighbour can supply a temporary copy.';
      return;
    }
    throw Error('Unknown claim action.');
  }
  async function exclusive(fn){
    if(busy||disposed)throw Error('The lab is unavailable.');
    busy=true;
    try{return await fn()}finally{busy=false}
  }
  const act=(action,opt={})=>exclusive(()=>update(action,opt));
  return {
    act,reset:()=>act('reset'),
    view:()=>exclusive(async()=>{
      const {person,lex,time,note}=run;
      const p=run.people.get(person)??empty(),candidates=[];
      for(const slot of p.slots){
        const {word,score}=await read(slot);
        const {source,time,kind,reliability}=slot;
        const copies=slot.valid.reduce((a,b)=>a+b,0);
        candidates.push({word,score,source,time,kind,reliability,copies,
          status:slot.superseded?'superseded':word==='Unavailable'?'erased':'active'});
      }
      const baseline=p.baseline?(await read(p.baseline)).word:'Unavailable';
      const bytes=p.slots.reduce((n,s)=>n+s.cells.byteLength+s.valid.byteLength,0);
      return {person,people:lex.names.slice(),time,note,baseline,candidates,bytes,
        threshold:fit.threshold,discarded:p.discarded,...decide(candidates,time,fit)};
    }),
    dispose(){disposed=true;run=blank();model.dispose()}
  };
}
