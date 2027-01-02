'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./runtime.cjs');
const key=m=>({bookId:m.bookId,revision:m.revision});
test('Distant edits, removed premises, UTF-16 source coordinates and book isolation',async()=>{
 const {dispatch:d}=await start();
 const load=text=>d({type:'importBook',text,title:'Test'});
 const ask=(m,limit)=>d({type:'askBook',...key(m),limit,question:'Where does the person Orla trusts live?'});
 const text='Chapter 1\r\n\r\n😀 A cafe\u0301. Orla trusts Vera.\r\n\r\nChapter 2\r\n\r\nVera lives in Perth.';
 const m=await load(text),other=await load(text.replaceAll('Vera','Ada').replace('Perth','Sydney'));
 assert.equal((await ask(m,1)).action,'UNKNOWN');
 const r=await ask(m,2);assert.deepEqual(r.values,['Perth']);
 assert.deepEqual(r.evidence.map(p=>text.slice(p.start,p.end)),['Orla trusts Vera.','Vera lives in Perth.']);
 for(const e of r.evidence)assert.equal((await d({type:'openEvidence',...key(m),...e,limit:2})).quote,text.slice(e.start,e.end));
 const revision=await d({type:'reviseBook',...key(m),text:text.replace('Perth','Darwin')});
 await assert.rejects(ask(m,2));
 assert.deepEqual((await ask(revision,2)).values,['Darwin']);
 for(const part of ['Orla trusts Vera.','Vera lives in Perth.']){
  const cut=await load(text.replace(part,'They waited.'));
  const a=await ask(cut,2);
  assert.deepEqual([a.action,a.evidence,a.values],['UNKNOWN',[],[]]);
 }
 await d({type:'deleteBook',...key(revision)});
 await assert.rejects(ask(revision,2));
 assert.deepEqual((await ask(other,2)).values,['Sydney']);
});
test('Titles, separate siblings, no promotion of allegations and source-dependent engagement',async()=>{
 const {dispatch:d}=await start();
 async function ask(text,question){
  const m=await d({type:'importBook',text,title:'Reading'});
  return d({type:'askBook',...key(m),limit:m.committed,question});
 }
 const s='Mr. Rivera lives in Leeds.\n\nMiss Rivera lives in Bath.';
 assert.equal((await ask(s,'Where does Rivera live?')).action,'CLARIFY');
 assert.deepEqual((await ask(s,'Where does Miss Rivera live?')).values,['Bath']);
 const tale='“Are you engaged to Mr. Vale?”\n\n“Yes, we are engaged.”\n\nIris will soon be the wife of Mr. Vale.\n\nThe family celebrated Vale’s marriage with Iris.';
 const q='Who does Iris marry?';
 assert.deepEqual((await ask(tale,q)).values,['Mr. Vale']);
 assert.deepEqual((await ask(tale.replaceAll('Vale','Wood'),q)).values,['Mr. Wood']);
 for(const line of tale.split('\n\n'))assert.equal((await ask(tale.replace(line,'They met again.'),q)).action,'UNKNOWN');
});
