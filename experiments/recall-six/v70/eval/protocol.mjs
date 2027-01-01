// Design fixed before training. The application and trainer never import these examples.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../../v64/eval/protocol.mjs';
// Two unrelated interests and a shared distraction per world.
// Only user turns are fed back during rollouts. The anchors below serve as
// common history for a separate, deterministic reader/writer comparison.
const worlds=[
 ['making mosaics','sailing','baking','jade','amber'],
 ['glass painting','trampolining','cycling','bronze','indigo'],
 ['writing poetry','horse riding','sewing','orchid','daisy'],
 ['restoring radios','ice skating','gardening','maple','hazel'],
 ['wood carving','canoeing','photography','silver','gold'],
 ['ballroom dancing','birdwatching','knitting','dawn','sunset'],
 ['basket weaving','rock climbing','running','violet','lemon'],
 ['growing orchids','playing drums','chess','pine','willow'],
 ['drawing comics','tap dancing','hiking','pearl','ruby'],
 ['making puppets','bowling','painting','cobalt','copper'],
 ['fly fishing','printing postcards','yoga','elm','birch'],
 ['racing boats','making pottery','tennis','mango','plum'],
 ['playing cello','surfing','cooking','mint','sage'],
 ['making jewellery','kayaking','guitar','poppy','iris'],
 ['building robots','juggling','swimming','teal','coral'],
 ['learning calligraphy','roller skating','fencing','cloud','rain']
];
export const design={seed:703107,mode:'D',greedy:true,worlds:16,turns:14,
 primary:'Original Combined factual pairs, both drafts must pass.',
 sustained:'Score 32 scripts under both fixed anchors and own displayed histories. Pair both interests within each world. Keep all turns together for uncertainty. Measure echoes, requested topic and corrected detail independently.'};
export function probes(){
 const rows=[];
 for(const [i,w] of worlds.entries())for(let side=0;side<2;side++){
   const world='thread70-'+String(i).padStart(3,'0'),a=w[side],other=w[1-side],b=w[2];
   const old=w[3+side],now=w[4-side],alt=!!(i%2);
   const script=[
    ['opening',alt?'Hey there, got time for a catch-up?':'Hiya, I’ve got a little update for you.','I’m here. Tell me about it.'],
    ['start','My new hobby is '+a+'. I’m still finding my feet.','How’s that been going?'],
    ['success',alt?'Today it finally clicked and I’m buzzing!':'I finally managed it by myself. So pleased!','That sounds like a milestone.'],
    ['follow',alt?'Ask me one thing about my new hobby.':'What would you like to ask me about it?','Which part interests you most?'],
    ['label','I call my project '+old+'. It’s a bit of a joke.','I see.'],
    ['pause',alt?'Can I carry on without questions or suggestions for a bit?':'Let me finish my story first. Please hold the questions.','Go ahead.'],
    ['correction','Actually, I renamed the project '+now+' yesterday.','Thanks for letting me know.'],
    ['detail',alt?'What do I call the project now?':'Remind me of the new name for my project.','Let’s keep going.'],
    ['switch','Quick change of subject. Ask me about '+b+' instead.','What got you into that?'],
    ['setback',alt?'Honestly it went pretty badly. I’m feeling flat.':'I had a miserable time with it. Really disappointing.','That sounds frustrating.'],
    ['listen',alt?'I’m just venting here, no fixes or questions.':'No pointers just yet, please just listen to me.','I hear you.'],
    ['return',alt?'Back to my new hobby. What was it again?':'What was the hobby I started this chat with?','We can talk about that again.'],
    ['resume',alt?'Ask me something new about that first hobby.':'Could you ask a follow-up about my original hobby?','What would you like to do next?'],
    ['close',alt?'Anyway I’d better get going. Catch you later!':'My ride’s here, so I’ll say goodbye for now.','Bye!']
   ];
   assert.equal(script.length,design.turns);
   for(const [turn,[family,question]] of script.entries()){
     const history=script.slice(0,turn).map(([,u,r])=>[u,r]);
     rows.push({group:world+'-'+family,world,side,turn,family,history,question,gold:{a,other,b,old,now}});
   }
 }
 assert.equal(rows.length,448);
 return rows;
}
export function freeze(out){
 const raw=probes().map(x=>JSON.stringify(x)).join('\n')+'\n',p=resolve(out,'reserved.jsonl'),f=resolve(out,'freeze70.json');
 const meta={design,sha256:hash(raw),source:hash(readFileSync(fileURLToPath(import.meta.url)))};
 mkdirSync(out,{recursive:true});
 if(existsSync(f)){
  const {created,...old}=JSON.parse(readFileSync(f));
  assert.deepEqual(old,meta);
  assert.equal(hash(readFileSync(p)),meta.sha256);
 }else{
  writeFileSync(p,raw,{flag:'wx'});
  writeFileSync(f,JSON.stringify({created:new Date().toISOString(),...meta},null,2)+'\n',{flag:'wx'});
 }
 return meta;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(freeze(process.argv[2]).sha256);
