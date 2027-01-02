'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {start}=require('../chat/runtime.cjs');
const {make,rank,dot,labels,encode,update}=Continual;
test('The incremental update satisfies the batch ridge normal equations without training on old examples again',()=>{
 const m=make(),rows=['blue kite','silver kite','blue boat','green window','orange gate'].map((s,i)=>({x:encode(s),i}));
 for(const {x,i} of rows)update(m,x,i);
 const D=Continual.D;
 for(let c=0;c<5;c++){
  const w=m.W.slice(c*D,(c+1)*D),gradient=w.map(v=>.025*v);
  for(const {x,i} of rows){
   const r=dot(w,x)-Number(i===c);
   for(let j=0;j<D;j++)gradient[j]+=r*x[j];
  }
  assert(Math.hypot(...gradient)<1e-10);
 }
 assert.equal(m.n,rows.length);
});
test('One correction changes a single active cue. Undo reproduces earlier weights even after a restart.',async()=>{
 const memory=new Map(),app=await start({memory}),d=app.dispatch;
 const teach=(phrase,primary)=>d({type:'lesson',lesson:{phrase,primary}});
 let s=await teach('Blue lantern rising','celebrate');
 const id=s.lessons[0].id;
 s=await teach('A long winter','empathise');
 assert.equal(s.learning.tested,1);assert.equal(s.learning.retained,1);
 const active=()=>[...memory.values()][0].adaptive.social;
 const initial=structuredClone(active());
 const change=await d({type:'changeLesson',id,primary:'close'});
 assert.equal(change.learning.active,2);
 assert.equal(change.lessons[0].active,false);
 assert.notDeepEqual(active().W,initial.W);
 app.close();
 const fresh=await start({memory});
 const ask=async message=>(await fresh.dispatch({type:'ask',message})).history.at(-1);
 assert.equal((await ask('Blue lantern rising')).primary,'close');
 await fresh.dispatch({type:'undo',id:change.lessons.at(-1).id});
 assert.deepEqual(active(),initial);
 assert.equal((await ask('Blue lantern rising')).primary,'celebrate');
 assert.equal((await ask('A long winter')).primary,'empathise');
 assert.deepEqual(active(),initial);
});
test('Review required. Unknown users, imports and attached books do not train a personal model',async()=>{
 const {dispatch:d}=await start(),note='When I say “spring tide”, cheer me on.';
 let s=await d({type:'teachText',text:note});
 assert.equal(s.learning.norm,0);
 assert.equal(s.suggestions.length,1);
 await d({type:'rejectLesson',id:s.suggestions[0].id});
 s=await d({type:'ask',message:note});
 assert.equal(s.learning.updates,0);
 await d({type:'acceptLesson',id:s.suggestions[0].id});
 for(const scope of [{owner:'guest'},{temporary:true},{workspace:'second'}]){
  assert.equal((await d({type:'load',...scope})).learning.norm,0);
 }
 const {bookId,revision,title}=await d({type:'importBook',title:'Sample',text:'Chapter 1\n\n'+note});
 await d({type:'attach',attachment:{bookId,revision,title,limit:1}});
 await assert.rejects(d({type:'teachText',text:note}));
 await d({type:'ask',message:'When I say “stray light”, just listen.'});
 s=await d({type:'attach',attachment:null});
 assert.equal(s.learning.active,1);assert.equal(s.suggestions.length,0);
 s=await d({type:'delete'});
 assert.equal(s.learning.active,0);
 assert.equal((await d({type:'ask',message:'spring tide'})).history.at(-1).plan.adapter.used,false);
});
test('A taught relation transfers to new names in a note and a conversation, preserving earlier facts after undo',async()=>{
 const {dispatch:d}=await start();
 const training={type:'teachPattern',text:'Tali hangs her hat in Rome.',subject:'Tali',relation:'lives in',value:'Rome'};
 const sample='Noor hangs her hat in Bath.';
 await assert.rejects(d({type:'teachText',text:sample}));
 const s=await d(training);assert.equal(s.memories.length,0);
 const t=await d({type:'teachText',text:sample+'\nIra trusts Noor.'});
 assert.equal(t.pending.length,2);assert.equal(t.pending[0].patternId,s.patterns[0].id);
 for(const p of t.pending)await d({type:'approve',id:p.id});
 const ask=async message=>(await d({type:'ask',message})).history.at(-1);
 const question='Where does the person Ira trusts live?';
 assert.deepEqual((await ask(question)).values,['Bath']);
 const r=await d({type:'ask',message:'Correction, Noor hangs her hat in Perth.'});
 assert.equal(r.pending.length,1);
 assert.deepEqual((await ask(question)).values,['Bath']);
 await d({type:'approve',id:r.pending[0].id});
 assert.deepEqual((await ask(question)).values,['Perth']);
 await d({type:'undoPattern',id:s.patterns[0].id});
 assert.deepEqual((await ask(question)).values,['Perth']);
 await assert.rejects(d({type:'teachText',text:'Noor hangs her hat in Sydney.'}));
 await d({type:'forget',id:r.pending[0].id,removeSource:true});
 assert.equal((await ask(question)).primary,'abstain');
});
test('Stale, aborted and failed commits cannot publish a half-trained classifier',async()=>{
 let fail=false;
 const memory=new Map(),{dispatch:d}=await start({memory,beforeCommit(){if(fail)throw Error('interrupted')}});
 const s=await d({type:'load'});
 const lesson={type:'lesson',lesson:{phrase:'new season',primary:'greet'}};
 fail=true;
 await assert.rejects(d(lesson),/interrupted/);fail=false;
 assert.equal((await d({type:'load'})).learning.norm,0);
 const saved=await d(lesson);
 await assert.rejects(d({...lesson,revision:s.revision}));
 const controller=new AbortController();controller.abort();
 await assert.rejects(d({...lesson,signal:controller.signal}));
 assert.deepEqual((await d({type:'load'})).learning,saved.learning);
 const entry=[...memory.values()][0];
 entry.adaptive.social.W[0]=NaN;
 await assert.rejects(d({type:'load'}),e=>e.code==='CORRUPT');
});
test('Exact recovery is visible, and never extends to a question, new text or negated phrase',()=>{
 const a={primary:null,raw:'close'},l=[{id:'1',phrase:'Red flag rising',primary:'acknowledge'}];
 assert.equal(ChatApp.protect(l,'red flag rising!',a).recovered,true);
 for(const input of ['Not red flag rising','red flag rising?','“Red flag rising”','red flag rising today'])
  assert.equal(ChatApp.protect(l,input,a).recovered,undefined);
});
