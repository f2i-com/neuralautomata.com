import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {say} from '../free/model.mjs';
const data=JSON.parse(readFileSync(new URL('./fresh.json',import.meta.url),'utf8'));
const results=data.map(([topic,prompt,criterion,prior])=>{
  const history=prior?[{user:prior,reply:say(prior,[],1).text}]:[];
  const reply=say(prompt,history,history.length+1).text;
  return {topic,prompt,criterion,history,reply};
});
const file=new URL('./fresh-results.json',import.meta.url);
if(process.argv.includes('--record'))writeFileSync(file,JSON.stringify(results,null,2)+'\n');
const stored=JSON.parse(readFileSync(file,'utf8'));
assert.deepEqual(results,stored.map(({pass,...row})=>row));
for(const r of results)console.log(r.topic, r.history[0]?.reply||'', '→',r.reply);
if(!process.argv.includes('--record')){
  assert.ok(stored.every(r=>typeof r.pass==='boolean'));
  console.log('Manual relevance grades',stored.filter(r=>r.pass).length,'/',stored.length);
}
