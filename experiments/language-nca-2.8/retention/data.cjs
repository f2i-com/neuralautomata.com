'use strict';
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const crypto=require('node:crypto');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const run=path.resolve(__dirname,'..','runs','retention');
const acts=['celebrate','empathise','acknowledge','greet','close'];
const words=s=>s.split(' ');
const names=words('Elm Orchard River Maple Quarry Coast Willow Harbour Valley Lake Redbank Cove Ocean Pine Garden Cedar Hill Birch Forest Meadow');
const places=words('library bakery gallery theatre studio garden school workshop market museum');
const birds=words('tern robin swallow finch gull parrot ibis heron wren kingfisher');
const colours=words('purple scarlet pale bright lilac orange pink brown ruby grey');
const objects=words('canoe bench bridge cabin fence shelter tower ledge window roof');
const natural=[
 ['Our event at the @ sold out.', 'Every ticket to our event at the @ has been sold.'],
 ['We lost the funding for the @.', 'The funding for the @ fell through.'],
 ['The @ opens at noon.', 'The @ opens at twelve today.'],
 ['I just arrived at the @.', "I've made it to the @."],
 ["I'm heading home from the @.", "I'm leaving the @ for home now."]
];
function corpus(kind,seed){
 assert(['kit','natural'].includes(kind)&&[11,23,47].includes(seed));
 const input=execFileSync(process.execPath,[path.resolve(__dirname,'../kit28/learning/stream.cjs'),String(seed)],{encoding:'utf8'});
 const ops=input.trim().split('\n').map(line=>JSON.parse(line));
 const rows=[],seen=Array(5).fill(0);
 for(const x of ops){
  if(x.op!=='teach')continue;
  const i=rows.length,k=acts.indexOf(x.action),j=seen[k]++,name=names[Math.floor(j/10)]+' '+places[j%10];
  const decoy='A '+birds[i%10]+' flew over a '+colours[Math.floor(i/10)%10]+' '+objects[Math.floor(i/100)]+'.';
  let alt;
  if(kind==='natural'){
   [x.phrase,alt]=natural[k].map(s=>s.replace('@',name));
  }else{
   alt=x.phrase.replace(/ ([a-z]+)s$/,(_,w)=>' is '+({shine:'shining',rise:'rising',rattle:'rattling',hum:'humming',stop:'stopping',flashe:'flashing'}[w]||w+'ing'))+'.';
  }
  rows.push({phrase:x.phrase,alt,decoy});
 }
 assert.equal(new Set(rows.flatMap(r=>Object.values(r))).size,3000);
 assert.equal(ops.length,1231);
 const prefix=kind+'-'+seed;
 const base=path.join(run,prefix);
 fs.mkdirSync(run,{recursive:true});
 return {ops,rows,base,prefix,source:sha(input),digest:sha(JSON.stringify({rows,ops}))};
}
module.exports={corpus,sha,run};
