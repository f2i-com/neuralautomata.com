// Regenerate the overlap audit including the final app's rolling histories.
import {resolve} from 'node:path';
import {existsSync,mkdirSync,writeFileSync,appendFileSync,copyFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {lines,read,digest} from '../../eval/io.mjs';

const [root,app,out]=process.argv.slice(2);
assert(out&&!existsSync(out),'Supply the frozen study, privacy replay and a new audit folder.');
const full=read(resolve(root,'complete.json')),manifest=read(resolve(app,'manifest.json'));
const destination=resolve(out,'preflight.jsonl');
mkdirSync(out,{recursive:true});
copyFileSync(resolve(root,'reserved.jsonl'),resolve(out,'reserved.jsonl'));
writeFileSync(destination,'');
function add(folder,path){
 const rows=lines(path).map(({family,key,ids,question,supplied})=>({suite:folder,family,key,ids,question,supplied}));
 appendFileSync(destination,rows.map(r=>JSON.stringify(r)+'\n').join(''));
}
for(const [folder,arms] of Object.entries(full.scores)){
 for(const name of Object.keys(arms))add(folder,resolve(root,folder,name+'.jsonl'));
}
for(const folder of Object.keys(manifest.results)){
 const file=folder+'/app.jsonl',path=resolve(app,file);
 assert.equal(digest(path),manifest.files[file]);
 add('final-'+folder,path);
}
console.log('Additional app inputs prepared.',digest(destination));
