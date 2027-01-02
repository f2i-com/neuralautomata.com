'use strict';
// Optional synthetic evaluation cache. Only called by the CLI, never by Chat.
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const target=path.join(__dirname,'../runs');
const key=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const fingerprint=key(fs.readFileSync(path.join(__dirname,'../chat/context.js'))).slice(0,16);
const file=name=>path.join(target,name+'-'+fingerprint+'.bin');
function texts(name){
 let rows=require(path.join(__dirname,'../'+name+'.json'));
 if(name==='meaning/source'){
  rows=rows.filter((r,i)=>i%10<2).map(r=>[r.lessons[0],r.probes.near,r.probes.distant,r.probes.contrast,r.probes.reversal,r.probes.unrelated]);
 }else rows=rows.map(({lesson,phrase,near,far,distant,contrast,related,opposite,context,unrelated})=>[lesson||phrase,near,far||distant,contrast||opposite,related,context,unrelated]);
 return [...new Set(rows.flat().filter(Boolean))];
}
async function embed(name){
 const strings=texts(name),n=Math.min(6,strings.length);
 fs.mkdirSync(target,{recursive:true});
 const data=await Promise.all(Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>{
  const worker=new Worker(__filename,{workerData:strings.filter((_,j)=>j%n===i)});
  worker.on('error',reject).on('message',resolve);
 })));
 fs.writeFileSync(file(path.basename(name)),require('node:v8').serialize(new Map(data.flat())));
 console.log(name,strings.length,'strings encoded');
}
if(!isMainThread){
 require('../chat/context-weights.js');require('../chat/context.js');
 parentPort.postMessage(workerData.map(s=>[s,ChatContext.encode(s)]));
}else if(require.main===module)(async()=>{for(const name of process.argv.slice(2))await embed(name)})();
module.exports={embed,load:name=>require('node:v8').deserialize(fs.readFileSync(file(name)))};
