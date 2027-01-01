// Illustrative, unscored rollouts. Each version sees its own displayed history.
import {resolve} from 'node:path';
import {json} from '../eval/io.mjs';
import * as old from '../v68/review.mjs';
import * as next from './chat.mjs';
import {native as a,hashes as previous} from '../v68/native.mjs';
import {native as b,hashes as candidate} from './native.mjs';
const chats=[
  ['Hey, got a minute?', 'I took up baking last weekend.', 'I made my first loaf and it turned out really well!', 'Can you ask about the bread?', 'No more questions please, I just wanted to share.'],
  ['Just listen for now. My afternoon was a mess.', 'I spent ages on a drawing and spilled tea all over it.', 'Actually, one tip about drawing would help.', 'No tips, just one question please.'],
  ['I like jazz.', 'I prefer folk music now.', 'What did I like before?', 'What do I like now?', 'I have to go to work tomorrow.'],
  ['Otto is friends with Anaïs.', 'Where does Otto’s friend live?', 'Anaïs lives in Łódź.', 'Where does Otto’s friend live?']
];
for(const [name,api,load,hashes] of [['v68',old,a,previous],['v69',next,b,candidate]]){
 const model=await load(),runs=[];
 for(const qs of chats){
   const w=await api.workspace(),history=[],turns=[];
   for(const question of qs){
     const t=await api.prepare({question,history,snapshot:w.snapshot()},'D');
     const raw=await api.generate(t,model),r=await api.finish(t,raw,w.snapshot());
     if(r.stale||raw.status!=='ok')throw Error(question);
     const shown=r.checked&&r.checked!=='Unavailable'?r.checked:raw.text;
     turns.push({question,formatted:t.formatted,label:t.choice?.label,action:t.action,origin:r.origin,raw:raw.text,shown,verified:r.verified});
     history.push([question,shown]);
     console.log(name,question,'->',shown);
   }
   runs.push(turns);
 }
 json(resolve(process.argv[2],name+'.json'),{writer:hashes.model,runs});
}
