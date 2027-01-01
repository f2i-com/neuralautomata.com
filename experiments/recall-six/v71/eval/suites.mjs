// Compare the writer and the reader separately. Never pass expected answers to a model.
import assert from 'node:assert/strict';
import {lines,json,jsonl} from '../../eval/io.mjs';
import {fixtures} from '../../eval/fixtures.mjs';
import {sessions} from '../../v63/eval/protocol.mjs';
import {route,trace} from '../../v64/eval/engine.mjs';
import {factual,grade,kind,dialogue,summarize,compare} from '../../v65/eval/score.mjs';
import * as core from '../../core.mjs';
import * as compact from '../../v65/chat.mjs';
import * as previous from '../../v70/review.mjs';
import * as current from '../chat.mjs';
import {contrast,farewell} from '../../v67/eval/score.mjs';
import {diversity,metrics} from '../../v68/eval/score.mjs';
import {social} from '../../v69/eval/score.mjs';
import {gradeThread,threads} from '../../v70/eval/score.mjs';
import {score,summarize71} from './score.mjs';
import {measure,pairedActivities} from '../../v69/eval/measures.mjs';



const readers={prior:previous,candidate:previous,reader:current,app:current,heuristic:current,always:current,never:current};
const writers={prior:'prior',candidate:'candidate',reader:'prior',app:'candidate',unguarded:'candidate',heuristic:'candidate',always:'candidate',never:'candidate'};
const guardOff={...previous,finish:compact.finish};
const order=['prior','candidate','reader','app'];
const variants=[...order,'heuristic','always','never'];
const options=name=>order.includes(name)?{}:{gate:name};
const sizes={fixed71:696,live71:696,legacy:4000,routed:1000,fresh:1000,reserved:256,held:256,contrast:256,diversity:256,social69:256,matched:220,live:220,sustained:448,thread:448};

function collector(folder,cfg,names){
 const {to,sheets,full}=cfg;
 const which=folder==='matched'?'live':folder;
 const collected=Object.fromEntries(names.map(k=>[k,[]]));
 function add(name,t,r){
   const rec={tag:name,key:t.key,group:t.group,world:t.world,turn:t.turn,side:t.side,family:t.family,kind:t.kind,...trace(r),
    compression:r.compression,topic:r.topic,missingHint:r.missingHint,greeting:r.greeting,reviewed:r.reviewed,
    choice:r.choice,copyPlan:r.copyPlan,bound:r.bound,context:r.context,thread:r.thread,focus:r.focus,
    repaired:['Instruction repair','Conversation repair','Requested question'].includes(r.origin),error:r.raw.status!=='ok',grade:t.score(r)};
   collected[name].push(rec);
   // Primary blind review compares the two shipping configurations.
   if(['app','prior'].includes(name)&&folder!=='matched'&&(folder==='live71'||folder==='thread'||folder==='contrast'||folder==='diversity'||folder==='social69'||['intent','social','request','farewell'].includes(t.family))){
     sheets.push({tag:name,group:t.group,side:t.side,history:r.supplied,question:r.question,display:r.display});
   }
 }
 function save(){
   const arms={};
   for(const [name,rows] of Object.entries(collected)){
     assert(rows.length&&rows.length===collected.prior.length);
     if(full)assert.equal(rows.length,sizes[folder]);
     if(!['live','thread','live71'].includes(folder)&&name!=='prior')for(const [i,r] of rows.entries()){
       const a=collected.prior[i],b=['candidate','unguarded'].includes(name)?a:name==='app'?collected.reader[i]:null;
       assert.equal(a.key,r.key);
       assert.deepEqual(a.supplied,r.supplied);
       if(b){
         assert.deepEqual(b.evidence,r.evidence);
         assert.deepEqual(b.ids,r.ids);
       }
       if(!r.context&&!r.thread&&!r.focus&&!a.context){
         assert.deepEqual(a.evidence,r.evidence);
         assert.deepEqual(a.ids,r.ids);
       }
       if(name==='unguarded')assert.deepEqual(r.raw,collected.candidate[i].raw);
     }
     jsonl(to(folder+'/'+name+'.jsonl'),rows);
     const stat=arms[name]=summarize(which,rows);
     stat.compressed=rows.filter(r=>r.compression).length;
     stat.topic=rows.filter(r=>r.topic).length;
     stat.missingHint=rows.filter(r=>r.missingHint).length;
     stat.greeting=rows.filter(r=>r.greeting).length;
     stat.context=rows.filter(r=>r.context).length;
     stat.choices=rows.filter(r=>r.choice).length;
     stat.active=rows.filter(r=>r.choice?.active).length;
     stat.changed=rows.filter(r=>r.choice?.changed).length;
     stat.copyPlans=rows.filter(r=>r.copyPlan).length;
     stat.bindings=rows.filter(r=>r.bound).length;
     if(which==='live'||folder==='diversity')stat.diversity=metrics(rows);
     if(folder==='social69'){
       stat.natural=measure(rows,full);
       stat.diversity=stat.natural.families;
       if(full&&name!=='prior')stat.pairedActivities=pairedActivities(collected.prior,rows);
     }
     if(['sustained','thread'].includes(folder))stat.threads=threads(rows,name==='prior'?null:collected.prior);
     if(folder==='fixed71'||folder==='live71')stat.long=summarize71(rows,name==='prior'?null:collected.prior);
     if(which==='live'){
       stat.farewells={};
       for(const [family,part] of Object.entries(Object.groupBy(rows,r=>r.family))){
         stat.farewells[family]={n:part.length,draft:part.filter(r=>farewell(r.raw.text)).length,shown:part.filter(r=>farewell(r.display)).length,
           repaired:part.filter(r=>r.origin==='Conversation repair').length};
       }
     }
     if(name!=='prior')stat.vsPrior=compare(which,collected.prior,rows);
     if(name==='candidate'&&collected.unguarded)stat.vsUnguarded=compare(which,collected.unguarded,rows);
     if(name==='app'){
       stat.vsReader=compare(which,collected.reader,rows);
       stat.vsCandidate=compare(which,collected.candidate,rows);
       if(folder==='fixed71'||folder==='live71'){
         stat.gates={};
         for(const gate of ['heuristic','always','never'])stat.gates[gate]=summarize71(rows,collected[gate]).worlds;
       }

     }
   }
   json(to(folder+'/summary.json'),{scope:folder,arms});
   return arms;
 }
 return {add,save};
}
async function common(cfg,folder,tasks){
 const original=folder==='legacy',names=original?order.slice(0,2):folder==='fixed71'?variants:order;
 const store=collector(folder,cfg,names);
 for(let i=0;i<tasks.length;i+=96){
   const part=tasks.slice(i,i+96);
   for(const pair of original?[[0,1]]:folder==='fixed71'?[[0,1],[2,3],[4],[5],[6]]:[[0,1],[2,3]]){
     const module=original?core:readers[names[pair[0]]],batch=[];
     for(const t of part)batch.push(await route(module,t.question,t.history,t.mode,t.approvals,options(names[pair[0]])));
     for(const k of pair){
       const name=names[k],raw=await cfg.engine.decode(writers[name],batch.map(p=>p.turn));
       for(const [j,t] of part.entries())store.add(name,t,await batch[j].finish(raw[j]));
     }
   }
   if(!(i%960)||i+part.length===tasks.length)console.log(folder,i+part.length,'/',tasks.length);
 }
 return store.save();
}
export async function legacy(cfg,routed=false){
 const {to,full}=cfg;
 const {cases,labels}=fixtures({out:to('legacy'),split:full?'full':'smoke'});
 const label=new Map(labels.map(x=>[x.id,x])),jobs=cases.filter(t=>t.family!=='intent');
 if(!full)jobs.splice(2);
 assert.equal(jobs.length,full?1000:2);
 const tasks=jobs.flatMap(input=>(full&&!routed?['A','B','C','D']:['D']).map(mode=>{
   const key='main/'+input.id+'/'+mode+'/0';
   return {key,group:input.world,family:mode,side:input.side,kind:input.family,mode,
     question:input.question,history:input.history.map(x=>[x.user,x.assistant]),approvals:input.approvals,
     score:r=>factual(input,label.get(input.id),r,key)};
 }));
 const arms=await common(cfg,routed?'routed':'legacy',tasks);
 if(full){
   assert.equal(arms.prior.scores.D.rawAll,491);
   assert.equal(arms.prior.scores.D.shownAll,500);
 }
 return arms;
}
export function challenge(cfg,folder){
 const p={fresh:'challenge.jsonl',reserved:'v65/reserved.jsonl',held:'v66/reserved.jsonl',contrast:'v67/reserved.jsonl',diversity:'v68/reserved.jsonl',social69:'v69/reserved.jsonl'}[folder];
 const tests=lines(cfg.to(p)).filter(t=>cfg.full||t.group.endsWith('-000'));
 const map={request:'social',farewell:'social',rephrase:'binding',path:'retention'};
 return common(cfg,folder,tests.map(t=>({...t,key:t.group+'-'+t.side,kind:t.gold.item,
   score:r=>folder==='social69'?social(t,r):folder==='diversity'?diversity(t,r):folder==='contrast'?contrast(t,r):grade(folder==='held'?{...t,family:map[t.family]}:t,r)})));
}
export async function live(cfg){
 // Reconstruct the frozen 6.5 Compact histories. Replay those in every arm,
 // then independently feed each arm its own displays at every step.
 const names=[...order,'unguarded'],modules={...readers,unguarded:guardOff};
 const chats=sessions().filter(c=>cfg.full||['ask-0-0','ask-0-1','chat-0'].includes(c.group));
 const matched=collector('matched',cfg,names),own=collector('live',cfg,names);
 json(cfg.to('live/cases.json'),chats);
 const histories=Object.fromEntries([...names,'compact'].map(k=>[k,chats.map(c=>structuredClone(c.history))]));
 for(let j=0;j<Math.max(...chats.map(c=>c.turns.length));j++){
   const active=chats.map((_,i)=>i).filter(i=>chats[i].turns[j]);
   const anchor=[],frozen=structuredClone(histories.compact);
   for(const i of active)anchor.push(await route(compact,chats[i].turns[j].question,frozen[i]));
   const replies=await cfg.engine.decode('compact',anchor.map(t=>t.turn));
   for(const [k,i] of active.entries()){
     const r=await anchor[k].finish(replies[k]);
     histories.compact[i].push([r.question,r.display]);
   }
   for(const name of names){
     const batch=[],indices=[];
     for(const i of active)batch.push(await route(modules[name],chats[i].turns[j].question,frozen[i]));
     for(const [k,i] of active.entries()){
       const h=histories[name][i];
       if(JSON.stringify(h)===JSON.stringify(frozen[i]))indices.push(k);
       else{
         indices.push(batch.length);
         batch.push(await route(modules[name],chats[i].turns[j].question,structuredClone(h)));
       }
     }
     const raw=await cfg.engine.decode(writers[name],batch.map(t=>t.turn));
     for(const [k,i] of active.entries()){
       const test=chats[i].turns[j],g=chats[i].group,p=indices[k];
       const t={key:g+'-'+j,group:test.pair||g,side:j,kind:test.kind,family:kind(test),score:r=>dialogue(test,r)};
       const shared=await batch[k].finish(raw[k]),actual=p===k?shared:await batch[p].finish(raw[p]);
       assert.deepEqual(actual.supplied,histories[name][i]);
       matched.add(name,t,shared);
       own.add(name,t,actual);
       histories[name][i].push([test.question,actual.display]);
     }
   }
 }
 return {matched:matched.save(),live:own.save()};
}


// Two runs of the same questions. The frozen arm uses scripted replies,
// the rolling arm shows each reader its own actual earlier displays.
export async function threadsRun(cfg){
 const cases=lines(cfg.to('v70/reserved.jsonl')).filter(t=>cfg.full||t.world==='thread70-000');
 const task=t=>({...t,key:t.group+'-'+t.side,score:r=>gradeThread(t,r)});
 const sustained=await common(cfg,'sustained',cases.map(task));
 const store=collector('thread',cfg,order);
 const groups=Object.values(Object.groupBy(cases,t=>t.world+'-'+t.side));
 const bank=Object.fromEntries(order.map(name=>[name,groups.map(()=>[])]));
 for(let j=0;j<14;j++){
   const step=groups.map(t=>task(t[j]));
   for(const name of order){
     const batch=[];
     for(const [i,t] of step.entries()){
       const history=bank[name][i];
       assert.equal(j,history.length);
       assert.deepEqual(history.map(h=>h[0]),t.history.map(h=>h[0]));
       batch.push(await route(readers[name],t.question,structuredClone(history)));
     }
     const drafts=await cfg.engine.decode(writers[name],batch.map(x=>x.turn));
     for(const [i,t] of step.entries()){
       const r=await batch[i].finish(drafts[i]);
       assert.deepEqual(r.supplied,bank[name][i]);
       store.add(name,t,r);
       bank[name][i].push([t.question,r.display]);
     }
   }
   if(j%4===0||j===13)console.log('thread',j+1,'/ 14');
 }
 return {sustained,thread:store.save()};
}

// Only user requests and supplied text are passed to route(). The grading
// manifest is consulted exclusively by the scoring closure after finish().
export async function longRun(cfg){
 const key=t=>t.group+'-'+t.side;
 const labels=new Map(lines(cfg.to('grading.jsonl')).map(g=>[key(g),g]));
 const cases=lines(cfg.to('reserved.jsonl')).filter(t=>cfg.full||t.world==='away71-000');
 const task=t=>({...t,key:key(t),score:r=>score({...t,gold:labels.get(key(t))},r)});
 const fixed71=await common(cfg,'fixed71',cases.map(task));
 const store=collector('live71',cfg,variants),groups=Object.values(Object.groupBy(cases,t=>t.world+'-'+t.side));
 const histories=Object.fromEntries(variants.map(k=>[k,groups.map(()=>[])]));
 const total=Math.max(...groups.map(g=>g.length));
 for(let j=0;j<total;j++){
   const active=groups.map((_,i)=>i).filter(i=>j<groups[i].length);
   for(const name of variants){
     const batch=[];
     for(const i of active){
       const h=histories[name][i],t=groups[i][j];
       assert.equal(h.length,t.turn);
       assert.deepEqual(h.map(x=>x[0]),t.history.map(x=>x[0]));
       batch.push(await route(readers[name],t.question,structuredClone(h),'D',[],options(name)));
     }
     const drafts=await cfg.engine.decode(writers[name],batch.map(p=>p.turn));
     for(const [pos,i] of active.entries()){
       const r=await batch[pos].finish(drafts[pos]);
       assert.deepEqual(r.supplied,histories[name][i]);
       store.add(name,task(groups[i][j]),r);
       histories[name][i].push([r.question,r.display]);
     }
   }
   if(j%4===0||j+1===total)console.log('live71',j+1,'/',total);
 }
 return {fixed71,live71:store.save()};
}
