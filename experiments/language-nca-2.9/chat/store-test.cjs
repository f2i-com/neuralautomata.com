/* Run with node chat/store-test.cjs. Add --growth to estimate transcript growth. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const profiles=require('./profiles.js');
require('./vectors.js');require('./continual.js');require('./learning.js');
const {create}=require('./store.js');
const base={owner:'Aurelia',workspace:'home'};
const as=(store,scope=base)=>(type,fields={})=>store.dispatch({...scope,type,...fields});
const claim={subject:'user',relation:'lives in',value:'Perth'};
const packet=(turnId='u1',value=claim.value)=>({
 turnId,message:'I live in '+value+'.',answer:{
  primary:'teach',text:'Please review this first.',questionCount:0,values:[],evidence:[],
  plan:{evidence:[{turnId}]},memoryProposals:[{...claim,value}]
 }
});
const code=code=>e=>e.code===code;
async function approveOne(run){
 const s=await run('append',packet());
 return run('approve',{id:s.pending[0].id});
}

test('unavailable storage and explicit temporary mode stay isolated',async()=>{
 const memory=new Map();
 const blocked=await create({indexedDB:{open(){throw Error('denied')}},memory:undefined});
 const denied=as(blocked);
 assert.equal((await denied('load')).persistent,false);
 await approveOne(denied);
 blocked.close();
 const store=await create({memory}),personal=as(store),temp=as(store,{...base,temporary:true});
 assert.equal((await personal('load')).memories.length,0);
 await approveOne(temp);
 assert.equal((await temp('load')).memories.length,1);
 assert.equal((await personal('load')).memories.length,0);
 store.close();
 await assert.rejects(personal('load'));
 assert.equal((await as(await create({memory}),{...base,temporary:true})('load')).memories.length,0);
});

test('retries return the committed reply, and stale or conflicting writes do not change it',async()=>{
 const memory=new Map(),a=as(await create({memory})),b=as(await create({memory}));
 const {revision}=await a('load');
 const s=await a('append',{revision,...packet()});
 const retry=packet();retry.answer.text='A different draft';
 assert.deepEqual(await b('append',{revision,...retry}),s);
 await assert.rejects(b('append',{revision,...packet('u1','Hobart')}));
 await assert.rejects(b('append',{revision,...packet('u2')}),code('STALE_REVISION'));
 const both=await Promise.allSettled([a('append',{revision:s.revision,...packet('u2')}),b('append',{revision:s.revision,...packet('u3')})]);
 assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(both.find(x=>x.status==='rejected').reason.code,'STALE_REVISION');
 assert.equal((await b('load')).history.length,4);
 assert.equal((await b('load')).pending.length,1);
});

test('only the originating chat can approve a proposal. Owner and workspace partition the same stable IDs',async()=>{
 const store=await create({memory:new Map()}),a=as(store);
 const first=await a('append',packet()),id=first.pending[0].id;
 assert.equal(first.memories.length,0);
 const second=await a('new');
 assert.deepEqual(second.history,[]);assert.deepEqual(second.pending,[]);
 await assert.rejects(a('approve',{id}));
 for(const changed of [{owner:'Bernard'},{workspace:'elsewhere'}]){
  const other=as(store,{...base,...changed});
  const isolated=await other('load');
  assert.equal(isolated.history.length+isolated.pending.length+isolated.memories.length,0);
  await assert.rejects(other('resume',{sessionId:first.sessionId}));
  await assert.rejects(other('approve',{id}));
 }
 await a('resume',{sessionId:first.sessionId});
 const s=await a('approve',{id,value:'Albany'});
 assert.equal(s.memories[0].turnId,'u1');assert.equal(s.memories[0].value,'Albany');
 assert.ok(s.history[0].suppressed);
 await assert.rejects(a('approve',{id}));
 const resumed=await a('resume',{sessionId:second.sessionId});
 assert.deepEqual(resumed.memories,s.memories);assert.deepEqual(resumed.history,[]);
});

test('correction chain, retraction, rejection and session deletion survive reopening',async()=>{
 const memory=new Map(),a=as(await create({memory}));
 const first=await approveOne(a),id=first.memories[0].id;
 await a('new');
 await a('correct',{id,value:'Hobart'});
 await assert.rejects(a('correct',{id,value:'Old'}));
 const b=as(await create({memory}));
 const {memories:[old,next]}=await b('load');
 assert.equal(old.status,'superseded');assert.equal(old.supersededBy,next.id);
 assert.equal(next.supersedes,id);assert.equal(next.status,'current');assert.equal(next.value,'Hobart');
 const result=await b('retract',{id:next.id});
 assert.equal(result.memories.filter(x=>x.status==='current').length,0);
 assert.equal(result.memories[1].status,'retracted');
 const draft=await b('propose',{proposals:[{...claim,value:'Fremantle',sourceText:'New home.'}]});
 const rejected=await b('reject',{id:draft.pending[0].id});
 assert.equal(rejected.memories.length,2);assert.equal(rejected.pending.length,0);
 await b('delete',{sessionId:first.sessionId});
 const final=await as(await create({memory}))('load');
 assert.equal(final.sessions.length,1);assert.deepEqual(final.memories,[]);
 await assert.rejects(b('resume',{sessionId:first.sessionId}));
});

for(const removeSource of [false,true])test('forget suppresses the entire correction family and its dependent replies. Delete originals = '+removeSource,async()=>{
 const memory=new Map(),a=as(await create({memory}));
 const first=await approveOne(a),id=first.memories[0].id;
 const {memories:[,next]}=await a('correct',{id,value:'Hobart'});
 const oldExport=await a('export',{kind:'memories'});
 await a('new');
 await a('append',{turnId:'u2',message:'Where?',answer:{text:'Hobart',values:['Hobart'],plan:{evidence:[{memoryId:next.id}]}}});
 await a('forget',{id,removeSource});
 const b=as(await create({memory}));
 const latest=await b('load');
 assert.deepEqual(latest.memories,[]);assert.equal(latest.history[0].text,'Where?');
 if(removeSource)assert.equal(latest.history.length,1);
 else{
  assert.equal(latest.history[1].forgotten,true);assert.ok(!latest.history[1].plan);
 }
 const original=await b('resume',{sessionId:first.sessionId});
 assert.equal(original.history.length,removeSource?0:2);
 assert.ok(original.history.every(t=>t.forgotten));
 assert.equal(original.sessions[0].title,'New chat');
 await assert.rejects(b('import',oldExport),code('IMPORT_CONFLICT'));
});

test('book cutoffs prevent both replay and writes outside scope',async()=>{
 const a=as(await create({memory:new Map()}));
 const move=(limit,revision=2,bookId='book-4')=>a('attach',{attachment:{bookId,revision,title:'Novel',limit}});
 const p=await a('append',packet());
 const attached=await move(34);
 assert.deepEqual(attached.history,[]);assert.deepEqual(attached.pending,[]);
 await assert.rejects(a('approve',{id:p.pending[0].id}),code('BOOK_SCOPE'));
 await assert.rejects(a('propose',{proposals:[claim]}),code('BOOK_SCOPE'));
 await assert.rejects(a('export',{kind:'history'}));
 await a('append',packet('u2','Earlier'));
 await move(61);const full=await a('append',packet('u3','Later'));
 assert.equal(full.history.length,4);assert.deepEqual(full.pending,[]);
 const limited=await move(34);
 assert.equal(limited.history.length,2);assert.ok(!JSON.stringify(limited).includes('Later'));
 assert.equal((await move(61,3)).history.length,0);
 assert.equal((await move(61,2,'book-2')).history.length,0);
 const restored=await a('attach',{attachment:null});
 assert.deepEqual(restored.history,p.history);assert.deepEqual(restored.pending,p.pending);
});

test('repeated mentions produce one review card and are suppressed together on forget',async()=>{
 const memory=new Map(),a=as(await create({memory}));
 const s=await a('append',packet('first'));
 const draft=await a('append',packet('second'));
 assert.equal(draft.pending.length,1);
 await a('approve',{id:s.pending[0].id});
 const repeated=await a('append',packet('third'));
 assert.equal(repeated.pending.length,0);
 assert.ok(repeated.history.filter(t=>t.role==='user').every(t=>t.suppressed));
 await a('forget',{id:s.pending[0].id,removeSource:true});
 const reopened=await as(await create({memory}))('load');
 assert.deepEqual(reopened.history,[]);
 assert.deepEqual(reopened.memories,[]);
});

test('cross-owner corruption cannot promote or expose a fact',async()=>{
 const memory=new Map(),a=as(await create({memory}));
 await approveOne(a);
 const [row]=memory.values();row.memories[0].owner='Someone else';
 await assert.rejects(a('load'),code('CORRUPT'));
 await assert.rejects(a('export',{kind:'memories'}),code('CORRUPT'));
});

test('portable profiles carry no conversations, local facts or lessons. Switch, edit and undo',async()=>{
 const a=as(await create({memory:new Map()}));
 const approved=await approveOne(a),first=approved.profile;
 const p=profiles.presets[1];
 const changed=await a('persona',{profileId:p.id});
 assert.deepEqual(changed.memories,approved.memories);
 assert.deepEqual(changed.history,approved.history);
 assert.deepEqual(JSON.parse((await a('export')).data),p);
 assert.deepEqual((await a('undoProfile')).profile,first);
 const updated={...first,name:'Edited',revision:first.revision+1};
 const raw={data:JSON.stringify(updated)};
 const preview=await a('preview',raw);
 assert.equal(preview.changes.length,2);
 assert.deepEqual((await a('load')).profile,first);
 assert.deepEqual((await a('import',raw)).profile,updated);
 await assert.rejects(a('import',{data:JSON.stringify(first)}),code('STALE_PROFILE'));
 assert.deepEqual((await a('undoProfile')).profile,first);
 const custom={...first,id:'tester',name:'Tester'};
 await a('import',{data:JSON.stringify(custom)});
 assert.deepEqual((await a('undoProfile')).profiles.map(v=>v.id).sort(),profiles.presets.map(v=>v.id).sort());
 const lesson=await a('lesson',{lesson:{phrase:'Another win!',primary:'celebrate'}});
 assert.equal(lesson.lessons[0].primary,'celebrate');
 assert.deepEqual((await a('undo',{id:lesson.lessons[0].id})).lessons,[]);
 const erased=await a('erase');
 assert.deepEqual(erased.history,[]);assert.deepEqual(erased.memories,[]);assert.equal(erased.sessions.length,1);
});

test('selected facts import for review, migrate v1 bundles and reject conflicts atomically',async()=>{
 const a=as(await create({memory:new Map()})),b=as(await create({memory:new Map()}));
 const first=await approveOne(a),id=first.memories[0].id;
 const v=await a('propose',{proposals:[{subject:'user',relation:'name',value:'Aurelia'}]});
 await a('approve',{id:v.pending[0].id});
 const subset=await a('export',{kind:'memories',ids:[id]});
 const json=JSON.parse(subset.data);
 assert.equal(json.records.length,1);
 assert.deepEqual(Object.keys(json.records[0]).sort(),['id','relation','subject','value']);
 const legacy={...json,schemaVersion:1,memories:json.records};
 delete legacy.records;
 const imported=await b('import',{data:JSON.stringify(legacy)});
 assert.equal(imported.pending[0].id,id);assert.equal(imported.memories.length,0);
 assert.equal((await b('preview',subset)).duplicates,1);
 assert.equal((await b('import',subset)).pending.length,1);
 await b('approve',{id});
 const before=await b('load');
 const conflict={data:JSON.stringify({...json,records:[{...json.records[0],id:'newid',value:'Sydney'},{...json.records[0],value:'Albany'}]})};
 assert.equal((await b('preview',conflict)).conflicts,1);
 await assert.rejects(b('import',conflict),code('IMPORT_CONFLICT'));
 assert.deepEqual(await b('load'),before);
 for(const data of [
  subset.data.replace('"owner"','"owner":"Other","own\\u0065r"'),
  subset.data.replace('"records"','"__proto__":{},"records"'),
  subset.data.replace(id,'../../bad'),
  JSON.stringify({...json,owner:'Other'}),
  JSON.stringify({...json,workspace:'Other'}),
  JSON.stringify({...json,schemaVersion:12}),
  JSON.stringify({...json,records:[...json.records,...json.records]}),
  JSON.stringify({...json,records:[...json.records,{id:'bad'}]}),
  JSON.stringify({...json,records:[{...json.records[0],cache:'unsupported'}]}),
  'not JSON'
 ]){
  await assert.rejects(b('import',{data}));
  assert.deepEqual(await b('load'),before);
 }
});

test('history import is transcript only. No automatic writes or plan state',async()=>{
 const a=as(await create({memory:new Map()})),b=as(await create({memory:new Map()}));
 const first=await approveOne(a);
 const file=await a('export',{kind:'history'});
 assert.ok(!file.data.includes('"plan"'));
 const s=await b('import',file);
 assert.equal(s.sessionId,first.sessionId);
 assert.equal(s.history.length,2);assert.ok(s.history.every(t=>t.imported));
 assert.deepEqual(s.pending,[]);assert.deepEqual(s.memories,[]);
 assert.equal((await b('preview',file)).duplicates,2);
 assert.equal((await b('import',file)).sessions.length,s.sessions.length);
 const conflict={data:file.data.replace('Perth','Sydney')};
 await assert.rejects(b('import',conflict),code('IMPORT_CONFLICT'));
});

test('interruption and quota failure leave the previous commit intact. Corrupt stores fail closed',async()=>{
 const memory=new Map();
 const a=as(await create({memory}));
 const s=await approveOne(a),file=await a('export',{kind:'memories'});
 const stop=new AbortController();
 const b=as(await create({memory,beforeCommit:m=>{
  if(m.type==='import')throw Error('Quota exhausted');
  stop.abort();
 }}));
 await assert.rejects(b('append',{...packet('u2'),signal:stop.signal}),code('CANCELLED'));
 await assert.rejects(b('import',file),/Quota/);
 assert.deepEqual(await a('load'),s);
 const [key]=memory.keys();memory.set(key,{...memory.get(key),sessions:null});
 await assert.rejects(a('load'),code('CORRUPT'));
 assert.equal(memory.get(key).sessions,null);
});

if(process.argv.includes('--growth'))test('optional serialized footprint of simulated conversations',async()=>{
 for(const count of [100,1000,10000]){
  const memory=new Map(),a=as(await create({memory}));
  const records=Array.from({length:count},(_,i)=>({id:'t'+i,role:i%2?'assistant':'user',
   text:i%2?'I will check the references.':'Can you verify the citations?',at:'2026-01-01T00:00:00.000Z'}));
  const data=JSON.stringify({...base,schemaVersion:2,kind:'history',sessionId:'large',title:'Import',records});
  await a('import',{data});
  const start=performance.now(),view=await a('append',packet('last'));
  assert.equal(view.history.length,count+2);
  console.log(JSON.stringify({importedTurns:count,serializedBytes:Buffer.byteLength(JSON.stringify([...memory.values()][0])),
   pairAppendMs:Math.round((performance.now()-start)*100)/100}));
 }
});
