// Compare a repeated validation without counting its cases as new worlds.
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {lines,dataHash,digest,json,read} from '../../eval/io.mjs';
const [original,rerun,out]=process.argv.slice(2);
assert(out,'Supply the two complete study paths and output JSON');
const result={equal:{},count:0};
for(const file of ['challenge.jsonl','reserved.jsonl','blind.jsonl','private-key.jsonl','backend.json']){
 const same=digest(resolve(original,file))===digest(resolve(rerun,file));
 assert(same,file);
 result.equal[file]=same;
}
for(const folder of ['legacy','routed','live','fresh','reserved']){
 const filename=folder+'/summary.json';
 assert.equal(digest(resolve(original,filename)),digest(resolve(rerun,filename)));
 for(const tag of Object.keys(read(resolve(original,filename)).arms)){
   const file=folder+'/'+tag+'.jsonl';
   const strip=base=>lines(resolve(base,file)).map(r=>{
      if(r.parser)delete r.parser.ms;
      delete r.parserMs;
      return dataHash(r);
   });
   const a=strip(original),b=strip(rerun);
   const exact=a.reduce((n,x,j)=>n+(x===b[j]),0);
   assert.equal(a.length,b.length);
   result.equal[file]={exact,n:a.length};
   result.count+=a.length;
   assert.equal(exact,a.length,file);
 }
}
json(resolve(out),result);
console.log(result.count,'matching trial records, excluding parser timings');
