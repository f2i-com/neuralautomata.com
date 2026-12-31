// Same typed events as cells.mjs, without targets or intermediate answer keys.
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createGrid} from '../memory/grid.mjs';

const {worlds,names,fields,words}=JSON.parse(readFileSync(0,'utf8'));
const outputs=[],bytes=[],times=[];
const ids=new Map(words.map((word,i)=>[word,i]));
const stats={sleeps:0,reloads:0,reads:0,missing:0,first:0};
let grid;
function read([p,path]){
  const trace=[];
  for(const f of path){
    const {value,rank}=grid.probe(names[p],fields[f]);
    stats.reads++;
    if(value===null){
      stats.missing++;
      trace.push(words.length);
      break;
    }
    if(!ids.has(value)||!(rank>0))throw Error('Unexpected grid result');
    if(rank===1)stats.first++;
    const v=ids.get(value);
    trace.push(v);
    if(v>=names.length)break;
    p=v;
  }
  return trace;
}
for(const [i,world] of worlds.entries()){
  grid=createGrid();
  for(const phase of world){
    if(phase.reopen){
      const snapshot=JSON.stringify(grid.save());
      bytes.push(Buffer.byteLength(snapshot));
      grid=createGrid();
      grid.load(JSON.parse(snapshot));
      stats.reloads++;
    }
    for(const [p,f,v] of phase.writes)grid.teach(names[p],fields[f],words[v]);
    for(const q of phase.queries){
      const start=performance.now();
      const trace=read(q);
      if(i>1&&phase.name==='filled')times.push(performance.now()-start);
      outputs.push(trace);
    }
    // No idle pass between the writes and the questions they affect.
    // Sleep after all questions, before moving to the next phase or visit.
    grid.sleep();
    stats.sleeps++;
  }
}
const prototypeScalars=grid.save().weights.reduce((n,row)=>n+row.length,0);
process.stdout.write(JSON.stringify({outputs,times,bytes,stats,prototypeScalars}));
