// Exercise the shipped portable model and the real save/load path.
// Input consists only of typed writes, questions and visit boundaries.
import {createSession,controlText} from '../recall/conversation/dialogue.mjs';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';

const {worlds,names,fields,words}=JSON.parse(readFileSync(0,'utf8'));
const session=await createSession();
const outputs=[],times=[],bytes=[];
const id=new Map([...words,'Unknown'].map((x,i)=>[x,i]));
async function read([p,path]){
  const trace=[];
  for (const f of path){
    const r=await session.send(controlText(names[p],fields[f]));
    if(!id.has(r.answer) || r.choices)throw Error(JSON.stringify(r));
    const v=id.get(r.answer);
    trace.push(v);
    if(v>=names.length)break;
    p=v;
  }
  return trace;
}
for(const [i,world] of worlds.entries()){
  session.reset();
  const seen=new Set();
  for(const phase of world){
    if(phase.reopen){
      const data=JSON.stringify(session.save());
      bytes.push(Buffer.byteLength(data));
      session.reset();
      session.load(JSON.parse(data));
    }
    for(const [p,f,v] of phase.writes){
      const key=5*p+f;
      const command=(seen.has(key)?'Actually, ':'')+controlText(names[p],fields[f],words[v]);
      const r=await session.send(command);
      if(r.choices || r.value!==words[v])throw Error(JSON.stringify({command,r}));
      seen.add(key);
    }
    for(const q of phase.queries){
      const start=performance.now();
      const trace=await read(q);
      if(i>1 && phase.name==='filled')times.push(performance.now()-start);
      outputs.push(trace);
    }
  }
}
const stateBytes=session.model.cells.byteLength;
session.dispose();
process.stdout.write(JSON.stringify({outputs,bytes,times,stateBytes}));
