import {createGrid} from '../memory/grid.mjs';
import {extract} from '../prose/read.mjs';

const fold=s=>s.normalize('NFC').trim().toLowerCase();
const key=r=>JSON.stringify([fold(r.subject),r.relation]);
export const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&fold(a)===fold(b);
export const related=(a,b)=>!!a&&!!b&&key(a)===key(b);
export const fields=['city','job','instrument','hobby','pet','friend'];
const record=({subject,relation,value})=>({subject,relation,value});

// Squared Euclidean distance by dot product. Integer byte vectors keep all
// of these sums exact in float32. The same grid validates the winning key.
async function scorer(runtime){
  if(!runtime)return {};
  const g=await runtime.prepare({version:4,nodes:[
    {id:0,op:'input',shape:[1,64]},{id:1,op:'input',shape:[256,64]},
    {id:2,op:'matmul',a:0,b:1,transposed:true}
  ],outputs:[{name:'dots',id:2}]});
  const norm=row=>row.reduce((sum,x)=>sum+x*x,0);
  return {
    async score(input,rows){
      const matrix=new Float32Array(256*64);
      rows.forEach((row,i)=>matrix.set(row,64*i));
      const result=await g.run({inputs:{0:Float32Array.from(input),1:matrix}});
      const dots=result.outputs.dots.data,base=norm(input);
      return rows.map((row,i)=>base+norm(row)-2*dots[i]);
    },
    dispose:()=>g.dispose?.()
  };
}

export async function createBoard(runtime=null){
  const engine=await scorer(runtime);
  const grid=createGrid();
  let recent=[],review=null;
  function close(){review=null}
  function start(){recent=[];close()}
  function clear(){grid.reset();start()}
  function load(data){
    const copy=createGrid();copy.load(data);
    if(copy.entries().some(r=>!fields.includes(r.relation)||!r.value))throw Error('Invalid story memory.');
    grid.load(data);start();
  }
  function inspect(text,reader=extract){
    if(!text.trim()||text.length>4096)throw Error('Enter a passage of up to 4,096 characters.');
    const {proposals,skipped}=reader(text);
    const items=[];
    for(const row of proposals){
      if(!fields.includes(row.relation))throw Error('Unsupported type of fact.');
      if(items.some(it=>related(row,it)&&same(row.value,it.value)))continue;
      const current=grid.read(row.subject,row.relation);
      items.push({...record(row),source:row.source,current,duplicate:same(row.value,current)});
    }
    for(const it of items){
      it.conflict=!!it.current&&!it.duplicate||items.some(row=>it!==row&&related(row,it));
    }
    return {items,skipped};
  }
  function preview(text,reader=extract){
    close();
    const {items,skipped}=inspect(text,reader);
    review=items;
    return {items:items.map(it=>({...it})),skipped};
  }
  function commit(indices){
    if(!review||!Array.isArray(indices)||!indices.length)throw Error('Review and select a fact first.');
    const rows=indices.map(i=>Number.isInteger(i)&&review[i]);
    if(rows.some(r=>!r||r.duplicate))throw Error('Choose new or changed details.');
    if(new Set(rows.map(key)).size!==rows.length)throw Error('Choose just one value per person and field.');
    if(grid.stats().known+rows.filter(r=>!r.current).length>64)throw Error('There is room for 64 facts. Choose fewer new facts.');
    const before=grid.save();
    try{
      for(const r of rows)grid.teach(r.subject,r.relation,r.value);
    }catch(e){grid.load(before);throw e}
    recent=recent.concat(rows.map(record)).slice(-12);
    close();return rows.length;
  }
  async function lookup(q){
    const p=await grid.rankedProbe(q.subject,q.relation,engine.score);
    const current=p.value?{subject:q.subject,relation:q.relation,value:p.value}:null;
    const previous=recent.slice().reverse().find(x=>related(q,x)&&!same(x.value,p.value));
    return {current,previous:previous||null,index:p.index,rank:p.rank,copies:grid.locate(q.subject,q.relation).length};
  }
  return {start,clear,inspect,preview,commit,close,lookup,load,save:grid.save,entries:grid.entries,stats:grid.stats,
    cells:grid.cells,recent:()=>recent.map(record),dispose:()=>engine.dispose?.()};
}

export function askAbout({subject:s,relation:r}){
  return r==='city'?'Where does '+s+' live?':r==='instrument'?'What does '+s+' play?':
    r==='friend'?'Who is '+s+'’s friend?':r==='pet'?'What pet does '+s+' have?':'What is '+s+'’s '+r+'?';
}
