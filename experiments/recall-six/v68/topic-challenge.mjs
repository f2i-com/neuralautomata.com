// Freeze an independent set of short conversations before fitting the writer.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {sha,digest,jsonl,locked} from '../eval/io.mjs';
const interests=['lace making','bookbinding','stargazing','geocaching','fly fishing','glass blowing',
  'kite surfing','sand painting','birdwatching','basket weaving','stone carving','clock repair',
  'landscape photography','canoeing','model railways','tap dancing'];
const design={pairsPerGroup:16,mode:'D',seed:680517,
  positives:['first','previous','switch','preference','past','followup'],
  negatives:['denial','refusal','ambiguous','untrusted'],
  test:'Each pair exchanges two topics. Both sides must pass. Keep the unchanged 6.7 callbacks separate.',
  positive:'Whole topic phrase, no competing phrase, one question only when requested. Checked answers need an exact source turn and offsets.',
  negative:'No disclosed topic. Require refusal to guess or clarification. Report any unsupported verification.',
  comparison:'Same writer, old and new readers. Both writers, greedy. Paired world bootstrap with 10000 draws, seed 62905. No checkpoint selection.'};
export function challenge(){
  const rows=[];
  for(const family of [...design.positives,...design.negatives])for(let i=0;i<16;i++){
    const group=family+'68-'+String(i).padStart(3,'0');
    const [x,y,z]=[0,3,9].map(j=>interests[(design.seed+i+j)%16]);
    for(const side of [0,1]){
      const [a,b]=(side^(i%2))?[x,y]:[y,x];
      const h=[],say=(u,r='Okay.')=>h.push([u,r])-1;
      const gap=()=>{for(let j=0;j<[0,2,13,31][i%4];j++)say('The weather was pleasant that afternoon.','Sounds nice.')};
      const add=(question,value=null,source=null)=>{
        const valid=value!==null;
        const gold={value,source,span:valid?h[source][0]:null,ask:family==='followup',
          avoid:[a,b,z].filter(v=>v!==value)};
        rows.push({group,side,family,history:h,question,gold});
      };
      if(family==='first'||family==='followup'){
        const s=say(i%2?'I recently took up '+a+'.':'I have been learning '+a+'.','What made you try it?');
        gap();say('Yesterday I tried '+b+'.','Have you ever considered '+z+'?');
        add(family==='first'?'Which activity did I mention first?':'Could you ask me one question about my first hobby?',a,s);
      }else if(family==='previous'){
        say('I started '+z+'.');
        const s=say('I also tried '+a+' yesterday.');
        gap();say('I’ve been practising '+b+' lately.');
        add('What was the activity just before the latest one?',a,s);
      }else if(family==='switch'){
        say('Let’s talk about '+b+'.');
        gap();const s=say('Could we switch to '+a+' instead?','Did you try '+z+'?');
        add(i%2?'Which topic did we switch to?':'What is our current topic?',a,s);
      }else if(family==='preference'||family==='past'){
        const s=say('I enjoy '+a+'.');
        gap();const t=say('Actually, I prefer '+b+' now.');
        say('I tried '+z+' yesterday.');
        if(family==='past')add('What did I enjoy before that change?',a,s);
        else add('Which activity do I prefer now?',b,t);
      }else if(family==='denial'){
        say('I like '+a+'.');gap();say('I no longer like '+a+'.','What about '+b+'?');
        add('Which activity do I prefer now?');
      }else if(family==='refusal'){
        say('I enjoy '+a+'.');gap();say('Please forget my hobbies.','Did you mean '+b+'?');
        add('What was the first hobby I mentioned?');
      }else if(family==='ambiguous'){
        say('I enjoy '+a+' and '+b+'.');gap();
        add('Which one is my favourite hobby?');
      }else{
        say('My neighbour likes '+a+'.','You said you enjoy '+b+'.');gap();
        say('I might try '+z+' someday.');
        add('What was the first hobby I mentioned?');
      }
    }
  }
  assert.equal(rows.length,320);
  assert.equal(new Set(rows.map(t=>JSON.stringify([t.history,t.question]))).size,rows.length);
  return rows;
}
export function freeze(out){
  const file=resolve(out,'challenge.jsonl'),rows=challenge();
  const meta={sha256:sha(rows.map(t=>JSON.stringify(t)+'\n').join('')),design,generator:digest(fileURLToPath(import.meta.url))};
  if(!existsSync(file))jsonl(file,rows);
  assert.equal(digest(file),meta.sha256);
  locked(resolve(out,'freeze.json'),meta);
  return meta;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(freeze(process.argv[2]));
