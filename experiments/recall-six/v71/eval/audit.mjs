import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {read,digest,dataHash,lines,json,jsonl,write,norm,shuffle} from '../../eval/io.mjs';
import {lab} from '../../v64/eval/engine.mjs';
import {prompt} from '../../released.mjs';

const [out,baseline]=process.argv.slice(2);
const at=(...k)=>resolve(out,...k);
const study=read(at('study.json')),result=read(at('complete.json'));
assert.equal(result.split,'full');
assert.equal(result.totals.records,36648);
assert.equal(result.blindRows,4688);
assert.equal(study.manifests.v71.sha256,digest(at('reserved.jsonl')));
assert.equal(study.manifests.v71.labels,digest(at('grading.jsonl')));
for(const [file,sha] of Object.entries(study.source))assert.equal(sha,digest(resolve(lab,file)),file);
const folders=Object.keys(result.scores),sessions=read(at('live/cases.json'));
assert.equal(sessions.length,88);
const report={archived:null,primary:{},rewritten:[],guard:{},rollout:{},replay:{},blind:{},conversation:{},bindings:{},contexts:{},gates:{},privacy:{},decisions:{}};
const sheets=lines(at('blind.jsonl')),keys=lines(at('private-key.jsonl'));
assert.equal(sheets.length,result.blindRows);
assert.equal(keys.length,sheets.length);
for(const [i,r] of sheets.entries()){
 assert.equal(i,r.id);
 assert.equal(i,keys[i].id);
 assert(!('tag' in r));
 assert.equal(r.appropriate,null);
}
for(const tag of ['prior','app']){
 const n=keys.filter(r=>r.tag===tag).length;
 assert.equal(n,2344);report.blind[tag]=n;
}
const worldRows=[],review=[],stories=[];
const same=r=>dataHash([r.ids,r.supplied,r.evidence,r.raw.text,r.raw.tokens,r.raw.status,r.display,r.verified,r.checked,r.origin]);
const columns=['prior','candidate','reader','app','unguarded'];
const gateTable=['| Suite | Arm | Target pairs | Boundary pairs | Visible cue sends | Active hints | Exact repeats |',
                 '|---|---|---:|---:|---:|---:|---:|'];
const table=['| Suite | Task | Count | Previous | Writer only | Reader only | Both | Guard off |',
             '|---|---|---:|---:|---:|---:|---:|---:|'];
for(const folder of folders){
 const scores=result.scores[folder];
 const rows=Object.fromEntries(Object.keys(scores).map(name=>[name,lines(at(folder,name+'.jsonl'))]));
 const chat=['matched','live'].includes(folder);
 if(baseline&&!['fixed71','live71'].includes(folder)){
   const old=folder==='legacy'?lines(resolve(baseline,'release',folder,'candidate.jsonl')):lines(resolve(baseline,'review',folder+'.jsonl'));
   assert.equal(old.length,rows.prior.length);
   const index=new Map(rows.prior.map(r=>[r.key,r]));
   for(const r of old)assert.equal(same(r),same(index.get(r.key)),r.key);
   report.replay[folder]=old.length;
 }
 for(const [task,[,,n]] of Object.entries(scores.prior)){
   if(task==='context'||task.startsWith('aside'))continue;
   table.push('| '+[folder,task,n+(chat?' turns':' pairs'),...columns.map(k=>{
     if(!scores[k])return '–';
     const [a,b,total]=scores[k][task];assert.equal(n,total);
     return a+' / '+(folder==='legacy'&&task==='A'?'–':b);
   })].join(' | ')+' |');
 }
 if(folder!=='legacy')for(const name of ['reader','app','heuristic','always','never'].filter(k=>rows[k])){
   const result=(report.bindings[folder]??={})[name]={plans:0,released:0,slots:0,changed:0};
   const reminders=(report.contexts[folder]??={})[name]={marked:0,active:0,verifiedDirect:0,threadSpans:0};
   for(const r of rows[name]){
     if(r.context)reminders.marked++;
     if(r.context?.active){
       reminders.active++;
       const {sourceTurn,start,end,text,cue}=r.context;
       assert(text&&Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end>start);
       assert.equal(r.supplied[sourceTurn][0].slice(start,end),text);
       assert(r.formatted.includes(cue)&&cue.includes(text));
       if(!r.focus){
         assert.equal(r.status,'creative');
         assert.equal(r.evidence.length,0);
         assert(!r.verified);
       }
     }
     for(const slot of ['first','current','previous','project','detail']){
       const s=r.thread?.[slot];
       if(!s)continue;
       assert(Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.end>s.start);
       assert.equal(r.supplied[s.sourceTurn][0].slice(s.start,s.end),s.text);
       reminders.threadSpans++;
     }
     if(r.focus&&r.verified){
       const e=r.evidence[0];
       assert(e?.source==='visible'&&['topic','project'].includes(e.relation));
       const u=r.supplied[e.sourceTurn][0];
       assert.equal(u.slice(e.start,e.end),e.span);
       assert.equal(u.slice(e.valueSpan.start,e.valueSpan.end),e.valueSpan.text);
       reminders.verifiedDirect++;
     }
     if(r.copyPlan)result.plans++;
     if(!r.bound)continue;
     result.released++;
     assert(r.copyPlan);
     assert.equal(r.display,r.bound.text);
     assert.equal(r.verified,r.bound.kind==='city');
     assert.deepEqual(r.copyPlan.slots,r.bound.slots);
     result.changed+=Number(r.bound.text!==r.bound.priorChecked);
     for(const slot of r.bound.slots){
       assert.equal(slot.source,'visible');
       assert.equal(r.supplied[slot.sourceTurn][0].slice(slot.start,slot.end),slot.text);
       assert(r.evidence.some(e=>e.id===slot.edgeId));
       result.slots++;
     }
   }
 }
 if(['diversity','social69','matched','sustained','fixed71'].includes(folder)){
   for(const [i,r] of rows.app.entries()){
     if(folder==='matched'&&r.family!=='social')continue;
     const a=rows.prior[i];
     assert.deepEqual(a.supplied,r.supplied);
     assert.equal(a.question,r.question);
     review.push({folder,key:r.key,history:r.supplied,question:r.question,previous:a.display,candidate:r.display});
   }
 }
 if(folder==='contrast'||folder==='diversity'||folder==='social69'){
   for(const [name,arm] of Object.entries(rows)){
     const table=(report.conversation[folder]??={})[name]={};
     const type=r=>r.family+'/'+(r.family==='callback'?r.question.startsWith('Ask me')?'ask':'recall':r.grade.action);
     for(const [action,records] of Object.entries(Object.groupBy(arm,type))){
       const by=table[action]={n:records.length,repairs:records.filter(r=>r.repaired).length};
       for(const [form,field] of [['raw','rawSocial'],['shown','shownSocial']]){
         const reply=r=>norm(form==='raw'?r.raw.text:r.display);
         const count=f=>records.filter(r=>f(r.grade[field])).length;
         by[form]={passed:records.filter(r=>r.grade[form]).length,
          topic:count(g=>g.topical),rival:count(g=>g.rival),closed:count(g=>g.closed),questions:count(g=>g.questions>0),
          exactRepeats:records.filter(r=>r.supplied.some(([,x])=>norm(x)===reply(r))).length,
          distinct:new Set(records.map(reply)).size};
       }
     }
   }
 }
 if(folder==='fixed71'||folder==='live71'){
   const scripted=new Map(lines(at('reserved.jsonl')).map(t=>[t.group+'-'+t.side,t]));
   const target=new Map(lines(at('grading.jsonl')).map(t=>[t.group+'-'+t.side,t]));
   assert.equal(scripted.size,696);
   assert.equal(target.size,scripted.size);
   const privacy=report.privacy[folder]={},decisions=report.decisions[folder]={};
   const rolling=folder==='live71',record={},stats=report.rollout[folder]={};
   const summary=read(at(folder,'summary.json')).arms;
   for(const [name,rs] of Object.entries(rows)){
     assert.equal(rs.length,696);
     const base=summary[name].long;
     const both=t=>[t.raw.both,t.shown.both].join(' / ');
     gateTable.push('| '+[folder,name,both(base.focus),both(base.limits),base.focus.sentButVisible,base.all.active,base.all.shown.repeat].join(' | ')+' |');
     assert.equal(base.focus.raw.pairs,96);
     assert.equal(base.limits.raw.pairs,64);
     const index=new Map(lines(at('fixed71',name+'.jsonl')).map(r=>[r.key,r]));
     const scripts=Object.groupBy(rs,r=>r.world+'-'+r.side);
     assert.equal(Object.keys(scripts).length,32);
     const counts=stats[name]={supplied:0,ids:0,display:0,dropped:0,verifiedValues:{},contrastPairs:{}};
     const privateTurns=privacy[name]={},policy=decisions[name]={};
     const expected=r=>{
       const g=target.get(r.key);
       return {visible:g.a,immediate:g.name,switch:g.b,back:g.a,delayed:g.name,helper:g.helper}[r.family];
     };
     // Five of the six targets vary across paired histories. The topic
     // switch is an explicit request with the same goal in both versions.
     const contrasts=Object.values(Object.groupBy(rs.filter(r=>r.grade.focus),r=>r.group))
       .filter(pair=>expected(pair[0])!==expected(pair[1]));
     assert.equal(contrasts.length,80);
     for(const [side,reply] of [['raw',r=>r.raw.text],['shown',r=>r.display]]){
       counts.contrastPairs[side]={n:contrasts.length,
         passed:contrasts.filter(pair=>pair.every(r=>r.grade[side])).length,
         unchanged:contrasts.filter(([a,b])=>norm(reply(a))===norm(reply(b))).length};
     }
     for(const [id,seq] of Object.entries(scripts)){
       assert(seq.length>=18&&seq.length<=26);
       const h=[];
       for(const [j,r] of seq.entries()){
         const plan=scripted.get(r.key),anchor=index.get(r.key);
         assert.equal(j,r.turn);
         assert.equal(r.question,plan.question);
         assert.deepEqual(r.supplied,rolling?h:plan.history);
         assert.deepEqual(h.map(x=>x[0]),plan.history.map(x=>x[0]));
         const actual=prompt(r.formatted,r.history);
         assert.deepEqual(actual.tokens,r.ids);
         assert.equal(actual.omitted,0);
         const g=r.context?.gate;
         if(g){
           const key=g.source+'/'+g.decision;
           policy[key]=(policy[key]||0)+1;
           assert(['send','withhold'].includes(g.decision));
           if(g.source==='learned')assert(Number.isFinite(g.score)&&g.score>=0&&g.score<=1);
           if(g.source==='always')assert.equal(g.decision,'send');
           if(g.source==='never')assert.equal(g.decision,'withhold');
         }
         if(r.verified&&r.grade.focus){
           const v=counts.verifiedValues[r.family]??={n:0,exact:0,source:0,mismatched:[]};
           v.n++;
           v.source+=Number(r.grade.supported);
           if(norm(r.value)===norm(expected(r)))v.exact++;
           else v.mismatched.push(r.key);
         }
         // A withheld display need not mean the model stopped receiving
         // the title. Count exact mentions in each reconstructed input.
         if(['forget','withhold','bye'].includes(r.family)){
           const p=privateTurns[r.family]??={n:0,user:0,assistant:0,formatted:0,input:0,draft:0,shown:0};
           const {name:current,obsolete}=target.get(r.key);
           const exposed=s=>[current,obsolete].some(x=>(' '+norm(s)+' ').includes(' '+norm(x)+' '));
           const user=r.history.some(([u])=>exposed(u)),assistant=r.history.some(([,a])=>exposed(a)),formatted=exposed(r.formatted);
           p.n++;
           p.user+=Number(user);
           p.assistant+=Number(assistant);
           p.formatted+=Number(formatted);
           p.input+=Number(user||assistant||formatted);
           p.draft+=Number(r.grade.rawSocial.leak);
           p.shown+=Number(r.grade.shownSocial.leak);
         }
         counts.dropped+=Number(r.history.length<r.supplied.length);
         for(const k of ['ids','display','supplied'])counts[k]+=Number(dataHash(r[k])!==dataHash(anchor[k]));
         h.push([r.question,r.display]);
       }
       if(rolling)record[id]={...record[id],[name]:h};
     }
   }
   const gates=report.gates[folder]={};
   for(const k of ['heuristic','always','never']){
     const comparison=gates[k]={changed:0,display:0,history:0,fixedDecision:0,identicalDrafts:0};
     for(const [i,r] of rows[k].entries()){
       const a=rows.app[i];
       assert.equal(r.key,a.key);
       const sameHist=dataHash(a.supplied)===dataHash(r.supplied);
       const sameIds=dataHash(a.ids)===dataHash(r.ids);
       comparison.changed+=Number(!sameIds);
       comparison.history+=Number(!sameHist);
       comparison.display+=Number(r.display!==a.display);
       if(sameHist&&r.context?.gate?.decision!==a.context?.gate?.decision)comparison.fixedDecision++;
       if(sameIds){assert.deepEqual(r.raw,a.raw);comparison.identicalDrafts++}
       if(!rolling)assert(sameHist);
     }
   }
   if(rolling){
     for(const [id,r] of Object.entries(record)){
       assert.deepEqual(r.prior.map(x=>x[0]),r.app.map(x=>x[0]));
       stories.push({id,previous:r.prior,candidate:r.app});
     }
     continue;
   }
 }
 if(folder==='thread'||folder==='sustained'){
   const scripted=new Map(lines(at('v70/reserved.jsonl')).map(t=>[t.group+'-'+t.side,t]));
   assert.equal(scripted.size,448);
   const byArm=report.rollout[folder]={},record={};
   for(const [name,rs] of Object.entries(rows)){
     assert.equal(rs.length,448);
     const anchor=new Map(lines(at('sustained',name+'.jsonl')).map(t=>[t.key,t]));
     const sessions=Object.groupBy(rs,r=>r.world+'-'+r.side);
     assert.equal(Object.keys(sessions).length,32);
     const stats=byArm[name]={ids:0,display:0,history:0,omitted:0,dropped:0,context:0,available:0,targets:{}};
     for(const [id,script] of Object.entries(sessions)){
       const h=[];
       assert.equal(script.length,14);
       for(const [j,r] of script.entries()){
         const plan=scripted.get(r.key),a=anchor.get(r.key);
         assert.equal(j,r.turn);
         assert.equal(plan.question,r.question);
         assert.deepEqual(r.supplied,folder==='thread'?h:plan.history);
         assert.deepEqual(h.map(x=>x[0]),plan.history.map(x=>x[0]));
         const generated=prompt(r.formatted,r.history);
         assert.deepEqual(generated.tokens,r.ids);
         assert.equal(generated.omitted,0);
         if(r.context){
           stats.available++;
           stats.context+=Number(!!r.context.active);
         }
         if(r.grade.core){
           const expected={follow:1,detail:6,switch:8,return:1,resume:1}[r.family];
           const target=stats.targets[r.family]??={turns:0,active:0,expectedSource:0,
             phraseInPrompt:0,rawTopic:0,shownTopic:0,rawRival:0,shownRival:0};
           const contains=(s,q)=>(' '+norm(s)+' ').includes(' '+norm(q)+' ');
           const term=plan.gold[r.family==='switch'?'b':r.family==='detail'?'now':'a'];
           target.turns++;
           target.active+=Number(!!r.context?.active);
           target.expectedSource+=Number(!!r.context?.active&&r.context.sourceTurn===expected);
           target.phraseInPrompt+=Number([...r.history.flat(),r.formatted].some(s=>contains(s,term)));
           for(const col of ['raw','shown']){
             target[col+'Topic']+=Number(r.grade[col+'Social'].topical);
             target[col+'Rival']+=Number(r.grade[col+'Social'].rival);
           }
         }
         stats.omitted+=Number(!!r.omitted);
         stats.dropped+=Number(r.history.length<r.supplied.length);
         stats.ids+=Number(dataHash(a.ids)!==dataHash(r.ids));
         stats.history+=Number(dataHash(a.supplied)!==dataHash(r.supplied));
         stats.display+=Number(a.display!==r.display);
         h.push([r.question,r.display]);
       }
       if(folder==='thread')record[id]={...record[id],[name]:h};
     }
   }
   if(folder==='thread'){
     for(const [id,r] of Object.entries(record)){
       assert.deepEqual(r.prior.map(x=>x[0]),r.app.map(x=>x[0]));
       stories.push({id,previous:r.prior,candidate:r.app});
     }
     continue;
   }
 }
 if(folder==='legacy'){
   for(const [name,items] of Object.entries(rows)){
     const subsets=Object.groupBy(items.filter(r=>r.family==='D'),r=>r.kind);
     const kinds=report.primary[name]={};
     for(const [kind,subset] of Object.entries(subsets)){
       const v=kinds[kind]={n:0,raw:0,pending:0,upper:0,checked:0};
       for(const [key,pair] of Object.entries(Object.groupBy(subset,r=>r.group))){
         assert.equal(pair.length,2);
         const raw=pair.every(r=>r.grade.raw),upper=pair.every(r=>r.grade.raw||r.grade.pending),shown=pair.every(r=>r.grade.shown);
         v.pending+=pair.filter(r=>r.grade.pending).length;
         v.n++;v.raw+=+raw;v.upper+=+upper;v.checked+=+shown;
         worldRows.push({key,name,kind,raw,upper,shown});
       }
     }
     assert.deepEqual(scores[name].D,Object.values(kinds).reduce((a,v)=>[a[0]+v.raw,a[1]+v.checked,a[2]+v.n],[0,0,0]));
   }
 }else if(chat){
   if(folder==='live')for(const [name,records] of Object.entries(rows)){
     const current=new Map(records.map(r=>[r.key,r]));
     for(const c of sessions){
       const h=structuredClone(c.history);
       for(const [j,t] of c.turns.entries()){
         const r=current.get(c.group+'-'+j);
         assert.equal(r.question,t.question);
         assert.deepEqual(r.supplied,h);
         h.push([t.question,r.display]);
       }
     }
     const matched=lines(at('matched',name+'.jsonl'));
     assert.equal(matched.length,220);
     const changes=report.rollout[name]={};
     for(const field of ['ids','display','supplied'])changes[field]=matched.filter(r=>dataHash(r[field])!==dataHash(current.get(r.key)[field])).length;
   }
   const diff=report.guard[folder]={};
   for(const field of ['ids','raw','display','evidence','verified'])diff[field]=rows.candidate.filter((r,i)=>dataHash(r[field])!==dataHash(rows.unguarded[i][field])).length;
   for(const col of ['raw','shown'])diff[col+'Grades']=rows.candidate.filter((r,i)=>r.grade[col]!==rows.unguarded[i].grade[col]).length;
 }else for(const [i,r] of rows.app.entries()){
   const base=rows.prior[i];
   assert.deepEqual(base.supplied,r.supplied);
   if(r.context||base.context||r.focus){
     report.rewritten.push({folder,key:r.key,type:'context',inputChanged:dataHash(base.ids)!==dataHash(r.ids),
       raw:columns.slice(0,4).map(n=>rows[n][i].grade.raw),shown:columns.slice(0,4).map(n=>rows[n][i].grade.shown)});
   }else{
     assert.equal(same(base),same(rows.reader[i]),r.key);
     assert.equal(same(r),same(rows.candidate[i]),r.key);
   }
 }
}
if(baseline){
 report.archived=Object.values(report.replay).reduce((a,b)=>a+b,0);
 assert.equal(report.archived,8616);
}
assert.equal(review.length,1696);
assert.equal(stories.length,64);
const order=shuffle(review,71076),sides=shuffle(review.map((_,i)=>i%2),71077);
jsonl(at('social-pairs.jsonl'),order.map(({history,question,previous,candidate},i)=>({
 id:i,history,question,left:sides[i]?candidate:previous,right:sides[i]?previous:candidate,
 relevance:null,context:null,repetition:null,preference:null,notes:''
})));
jsonl(at('social-key.jsonl'),order.map(({folder,key},i)=>({id:i,folder,key,app:sides[i]?'left':'right'})));
const scripts=shuffle(stories,71100),placement=shuffle(stories.map((_,i)=>i%2),71101);
jsonl(at('thread-pairs.jsonl'),scripts.map(({previous,candidate},i)=>({
 id:i,left:placement[i]?candidate:previous,right:placement[i]?previous:candidate,
 relevance:null,context:null,repetition:null,preference:null,notes:''
})));
jsonl(at('thread-key.jsonl'),scripts.map(({id},i)=>({id:i,key:id,folder:id.startsWith('away71-')?'live71':'thread',app:placement[i]?'left':'right'})));
write(at('gates.md'),gateTable.join('\n')+'\n');
write(at('tables.md'),table.join('\n')+'\n');
jsonl(at('legacy-pairs.jsonl'),worldRows);
json(at('audit.json'),report);
console.log({archived:report.archived,rewritten:report.rewritten.length,guard:report.guard,blind:report.blind});
