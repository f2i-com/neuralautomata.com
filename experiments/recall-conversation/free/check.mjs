// Native comparison checks exact sampled tokens. It makes no assumption
// about whether the output is a good answer.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {say,params} from './model.mjs';
import {config} from './weights.mjs';
const read=f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8'));
const vocab=config.lex.split(' '),data=read('native.json');
const results=[];
let maxDelta=0,total=0,matched=0;
function generate(t,h=[]){
  const output=say(t.q,h,t.seed);
  assert.deepEqual(output.prompt,t.prompt.map(i=>vocab[i]));
  const match=output.tokens.join(' ')===t.ids.map(i=>vocab[i]).join(' ');
  total++;
  if(match){
    matched++;
    const delta=Math.max(...output.scores.map((x,i)=>Math.abs(x-t.probabilities[i])));
    maxDelta=Math.max(delta,maxDelta);
  }else console.log('Sampling mismatch',t.q,t.seed,output.text);
  return output;
}
for(const row of data){
  const prior=row.first?[{user:row.first.q,reply:generate(row.first).text}]:[];
  const output=generate(row.reply,prior);
  const hit=row.topic?output.tokens.includes(row.topic):undefined;
  results.push({task:row.task,criterion:row.criterion,topic:row.topic,hit,
    prior:prior[0],user:row.reply.q,seed:row.reply.seed,text:output.text,
    ended:output.ended,newQuestion:row.reply.newQuestion,newReply:row.reply.newReply,unknowns:output.unknowns});
}
const groups={};
for(const task of new Set(results.map(r=>r.task))){
  const rows=results.filter(r=>r.task===task);
  groups[task]={n:rows.length,ended:rows.filter(r=>r.ended).length,
    newQuestions:rows.filter(r=>r.newQuestion).length,newReplies:rows.filter(r=>r.newReply).length,
    topicMentioned:rows.some(r=>r.topic)?rows.filter(r=>r.hit).length:null};
}
console.log({params,total,matched,maxDelta});
console.table(groups);
for(const row of results.filter(r=>r.task.startsWith('development')))console.log(row.user,'->',row.text);
const output={params,total,matched,maxDelta:+maxDelta.toPrecision(3),groups,results};
if(process.argv.includes('--write'))writeFileSync(new URL('results.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
else {
  const saved=read('results.json');
  assert(Math.abs(saved.maxDelta-output.maxDelta)<1e-7);
  saved.maxDelta=output.maxDelta;
  assert.deepEqual(saved,JSON.parse(JSON.stringify(output)));
}
