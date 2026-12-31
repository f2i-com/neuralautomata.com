// A single trained engine executes both sides of each matched comparison.
// All reads start with blank short context. Only vectors enter a prediction.
import {recall} from '../conversation/model.mjs';
import {parse} from '../conversation/lexicon.mjs';
import {vocab} from '../conversation/weights.mjs';
import {applyTurn,newLexicon} from '../conversation/turns.mjs';
import {damage,consolidate} from '../conversation/repair.mjs';
import {protectedTurn,createLedger,copyLedger,invalidate,repairCurrent,quietStep} from '../discourse/protect.mjs';

const names=['Mira','Niko','Ivy','Theo','Lena','Kai','Ari','Jude'];
const words=['lemons','tea','pears','olives','figs','peaches','apples','coffee'];
export const clone=s=>({...s,cells:s.cells.slice(),mask:s.mask.slice(),g:copyLedger(s.g)});
export const shift=s=>quietStep(s.cells,s.mask,s.g);
export const wound=(s,loss,seed,pattern)=>{
  s.mask=damage(s.cells,loss,seed,pattern);
  invalidate(s.g,s.mask);
};
export function ages(s,bank){
  return Array.from({length:5},(_,i)=>{
    const j=bank+64*i;
    return s.mask[j]?'missing':s.g.valid[j]&&s.g.revision[j]===s.g.current[bank]?'current':'old';
  });
}
export async function engine(runtime){
  const m=await recall(runtime);
  // A new story may move the edit to another person and another value.
  async function story(index=0,edit=true){
    m.reset();
    const mask=new Uint8Array(320),g=createLedger(64),banks=[];
    let lex=newLexicon(),count=0;
    const teach=async (person,value,settle)=>{
      const plan=parse(names[person]+' likes '+value+'.',lex,vocab);
      lex=plan.lex;
      const r=await protectedTurn(applyTurn,m,plan.turns[0],lex,!count,mask,false,g,++count,settle);
      banks[person]=r.bank;
    };
    const values=words.map((_,i)=>words[(i+Math.floor(index/8))%8]);
    for(let i=0;i<8;i++)await teach(i,values[i],true);
    const person=index%8,prior=values[person];
    if(edit){
      values[person]=['plums','bread','dates','mint'][Math.floor(index/8)%4];
      await teach(person,values[person],false);
    }
    return {g,mask,banks,lex,person,prior,values,names,cells:m.cells.slice()};
  }
  async function read(s,person,scale=1,policy='raw'){
    m.reset();m.cells.set(s.cells);
    const holes=s.mask.slice(),draft=copyLedger(s.g);
    let repair;
    if(policy==='original')repair=consolidate(m.cells,holes);
    if(policy==='protected')repair=repairCurrent(m.cells,holes,draft);
    if(scale!==1)for(let i=s.banks[person];i<320;i+=64)
      for(let j=i*48;j<i*48+48;j++)m.cells[j]*=scale;
    const plan=parse('What does '+names[person]+' like?',s.lex,vocab);
    const q=plan.turns[0];
    const answer=policy==='protected'||policy==='adaptive'?
      await protectedTurn(applyTurn,m,q,plan.lex,false,holes,policy==='adaptive',draft):
      await applyTurn(m,q,plan.lex,false,holes);
    return {...answer,word:answer.word==='Unknown'||answer.word.startsWith('<')?'Unknown':answer.word,
      repair,remaining:holes.reduce((a,b)=>a+b,0)};
  }
  async function correct(s,person,value){
    m.reset();m.cells.set(s.cells);
    const plan=parse(names[person]+' likes '+value+'.',s.lex,vocab);
    const next=1+Math.max(...s.g.current);
    const result=await protectedTurn(applyTurn,m,plan.turns[0],plan.lex,false,s.mask,false,s.g,next,true);
    s.cells=m.cells.slice();s.lex=plan.lex;s.values[person]=value;s.banks[person]=result.bank;
  }
  return {story,correct,read,dispose:()=>m.dispose()};
}
