// Optional unblinding. Only score complete, unchanged copies of the social sheet.
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {lines,digest,dataHash} from '../../eval/io.mjs';

const args=process.argv.slice(2),thread=args[0]==='--thread';
const [root,...files]=thread?args.slice(1):args,source=thread?'thread':'social';
if(!root||!files.length)throw Error('Supply the completed benchmark folder then one or more rated JSONL sheets.');
const cases=lines(resolve(root,source+'-pairs.jsonl')),key=lines(resolve(root,source+'-key.jsonl'));
assert(cases.length===(thread?64:1696)&&key.length===cases.length);
const dimensions=['relevance','context','repetition','preference'];
const result={ratings:[],agreements:{}},seen=new Set();
const scored=files.map(path=>{
 const hash=digest(path);
 assert(!seen.has(hash),'Duplicate review file');
 seen.add(hash);
 const items=lines(path).sort((a,b)=>a.id-b.id);
 assert.equal(items.length,cases.length);
 const report={sha256:hash,counts:{}};
 for(const [i,r] of items.entries()){
   for(const f of (thread?['id','left','right']:['id','history','question','left','right']))assert.equal(dataHash(r[f]),dataHash(cases[i][f]),'Changed review item '+i);
   assert.equal(key[i].id,i);
   const label=thread?key[i].folder:key[i].folder==='matched'?'sharedChat':((key[i].folder==='sustained'||key[i].folder==='fixed71')?key[i].key.split('-').at(-2):key[i].key.split(/6[89]-/)[0]);
   const counts=report.counts[label]??={};
   for(const field of dimensions){
     const vote=r[field];
     assert(['left','right','tie','both-poor'].includes(vote),'Incomplete review item '+i+' '+field);
     const outcome=vote==='left'||vote==='right'?vote===key[i].app?'v71':'v70':vote;
     const c=counts[field]??={v70:0,v71:0,tie:0,'both-poor':0};
     c[outcome]++;
   }
 }
 result.ratings.push(report);
 return items;
});
for(const f of dimensions){
 let agreement=0,pairs=0;
 for(const [i,items] of scored.entries())for(const other of scored.slice(i+1))for(const [j,item] of items.entries()){
   pairs++;agreement+=Number(item[f]===other[j][f]);
 }
 result.agreements[f]={agreement,pairs};
}
console.log(JSON.stringify(result,null,2));
