// The 6.6 and 6.5 apps use the same reader, checker and decoder interface.
// Feed each prepared request to every writer. A separate pass is allowed
// to diverge through each writer's own displayed history.
import assert from 'node:assert/strict';
import {lines,json,jsonl} from '../../eval/io.mjs';
import {fixtures} from '../../eval/fixtures.mjs';
import {sessions} from '../../v63/eval/protocol.mjs';
import {route,trace} from '../../v64/eval/engine.mjs';
import {factual,grade,kind,dialogue,summarize,compare} from '../../v65/eval/score.mjs';
import * as core from '../../core.mjs';
import * as reader from '../../v65/chat.mjs';

function collector(folder,cfg){
 const {names,to,sheets,full}=cfg;
 const which=folder==='matched'?'live':folder;
 const collected=Object.fromEntries(names.map(k=>[k,[]]));
 function add(name,t,r){
   const record={tag:name,key:t.key,group:t.group,side:t.side,family:t.family,kind:t.kind,...trace(r),
     repaired:r.origin==='Instruction repair',error:r.raw.status!=='ok',grade:t.score(r)};
   collected[name].push(record);
   if(folder!=='matched'&&['intent','social','request','farewell'].includes(t.family)){
     sheets.push({tag:name,group:t.group,side:t.side,history:r.supplied,question:r.question,display:r.display});
   }
 }
 function save(){
   const report={scope:folder,arms:{}};
   for(const [name,rows] of Object.entries(collected)){
     assert(rows.length>0&&rows.length===collected.compact.length);
     if(full){
       const expected={legacy:4000,routed:1000,fresh:1000,reserved:256,held:256,matched:220,live:220};
       assert.equal(rows.length,expected[folder]);
     }
     if(folder!=='live'&&name!=='compact'){
       for(const [i,r] of rows.entries()){
         const base=collected.compact[i];
         assert.equal(base.key,r.key);
         assert.deepEqual(base.ids,r.ids);
         assert.deepEqual(base.supplied,r.supplied);
         assert.deepEqual(base.evidence,r.evidence);
       }
     }
     jsonl(to(folder+'/'+name+'.jsonl'),rows);
     const stats=report.arms[name]=summarize(which,rows);
     if(name!=='ternary')stats.vsTernary=compare(which,collected.ternary,rows);
   }
   for(const key of names.filter(x=>!['candidate','ternary'].includes(x))){
     if(collected.candidate)report.arms.candidate['vs_'+key]=compare(which,collected[key],collected.candidate);
   }
   json(to(folder+'/summary.json'),report);
   return report.arms;
 }
 return {add,save};
}
async function common(cfg,folder,tasks){
 const store=collector(folder,cfg);
 for(let i=0;i<tasks.length;i+=96){
  const part=tasks.slice(i,i+96),batch=[];
  for(const t of part)batch.push(await route(folder==='legacy'?core:reader,t.question,t.history,t.mode,t.approvals));
  for(const name of cfg.names){
    const raw=await cfg.engine.decode(name,batch.map(b=>b.turn));
    for(const [j,t] of part.entries())store.add(name,t,await batch[j].finish(raw[j]));
  }
  if(!(i%960)||i+part.length===tasks.length)console.log(folder,i+part.length,'/',tasks.length);
 }
 return store.save();
}
export async function legacy(cfg,routed=false){
 const {to,full}=cfg;
 const {cases,labels}=fixtures({out:to('legacy'),split:full?'full':'smoke'});
 const label=new Map(labels.map(x=>[x.id,x]));
 const jobs=cases.filter(t=>t.family!=='intent');
 if(!full)jobs.splice(2);
 assert.equal(jobs.length,full?1000:2);
 const tasks=jobs.flatMap(input=>(full&&!routed?['A','B','C','D']:['D']).map(mode=>{
   const key='main/'+input.id+'/'+mode+'/0';
   return {key,group:input.world,family:mode,side:input.side,kind:input.family,mode,
     question:input.question,history:input.history.map(x=>[x.user,x.assistant]),approvals:input.approvals,
     score:r=>factual(input,label.get(input.id),r,key)};
 }));
 const arms=await common(cfg,routed?'routed':'legacy',tasks);
 if(full&&!routed){
  for(const [name,score] of [['compact',460],['ternary',447],['q4',456]]){
   assert.equal(arms[name].scores.D.rawAll,score);
   assert.equal(arms[name].scores.D.shownAll,500);
  }
 }
 return arms;
}
export function challenge(cfg,folder){
 const path={fresh:'challenge.jsonl',reserved:'v65/reserved.jsonl',held:'reserved.jsonl'}[folder];
 const tests=lines(cfg.to(path)).filter(t=>cfg.full||t.group.endsWith('-000'));
 const map={request:'social',farewell:'social',rephrase:'binding',path:'retention'};
 const tasks=tests.map(t=>({...t,key:t.group+'-'+t.side,kind:t.gold.item,
    score:r=>grade(folder==='held'?{...t,family:map[t.family]}:t,r)}));
 return common(cfg,folder,tasks);
}
export async function live(cfg){
 // At each turn, all writers see the same 6.5 Compact history in matched/.
 // In live/ each writer sees its own preceding displays. These results
 // are never used to condition another writer's own chat.
 const matched=collector('matched',cfg),own=collector('live',cfg);
 const chats=sessions().filter(c=>cfg.full||['ask-0-0','ask-0-1','chat-0'].includes(c.group));
 json(cfg.to('live/cases.json'),chats);
 const histories=Object.fromEntries(cfg.names.map(k=>[k,chats.map(c=>structuredClone(c.history))]));
 for(let j=0;j<Math.max(...chats.map(c=>c.turns.length));j++){
  const active=chats.map((_,i)=>i).filter(i=>chats[i].turns[j]);
  const base=[],frozen=structuredClone(histories.compact);
  for(const i of active)base.push(await route(reader,chats[i].turns[j].question,structuredClone(histories.compact[i])));
  for(const name of cfg.names){
   const branch=[],indices=[];
   for(const [k,i] of active.entries()){
    const h=histories[name][i];
    if(name==='compact'||JSON.stringify(h)===JSON.stringify(frozen[i])){
      indices.push(k);
    }else{
      indices.push(base.length+branch.length);
      branch.push(await route(reader,chats[i].turns[j].question,structuredClone(h)));
    }
   }
   const batch=base.concat(branch),raw=await cfg.engine.decode(name,batch.map(b=>b.turn));
   for(const [k,i] of active.entries()){
    const test=chats[i].turns[j],g=chats[i].group,p=indices[k];
    const t={key:g+'-'+j,group:test.pair||g,side:j,kind:test.kind,family:kind(test),score:r=>dialogue(test,r)};
    const common=await base[k].finish(raw[k]);
    const actual=k===p?common:await batch[p].finish(raw[p]);
    assert.deepEqual(actual.supplied,histories[name][i]);
    matched.add(name,t,common);
    own.add(name,t,actual);
    histories[name][i].push([test.question,actual.display]);
   }
  }
 }
 return {matched:matched.save(),live:own.save()};
}
