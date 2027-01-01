// Final turns and anchor transcripts are shareable for exclusions. Keep the
// grading manifest separate. Test-time prompts never include the grading keys.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../../v64/eval/protocol.mjs';
const settings=[
 ['making terrariums','weaving rugs','rowing','Opal','Pollen','June','Ivo'],
 ['landscape sketching','learning banjo','gardening','Fable','Kestrel','Etta','Kian'],
 ['bird ringing','bread making','skiing','Wren','Cider','Leo','Uma'],
 ['making marionettes','dyeing wool','chess','Twine','Ink','Pia','Jude'],
 ['sea kayaking','indoor climbing','printing','Granite','Brine','Elke','Lars'],
 ['building drones','pressing flowers','tennis','Lark','Pear','Lois','Enzo'],
 ['making lanterns','drawing maps','origami','Cove','Tide','Bea','Nate'],
 ['screen printing','whittling spoons','camping','Valley','Echo','Dara','Gus'],
 ['learning clarinet','clay modelling','running','Comet','Slate','Zara','Otis'],
 ['making chutney','repairing bikes','dancing','Holly','Finch','Neve','Theo'],
 ['outdoor photography','crochet','badminton','Drift','Ochre','Tess','Remy'],
 ['kite surfing','glass blowing','pottery','Reed','Elm','Seth','Lila'],
 ['puppet theatre','restoring furniture','cricket','Rocket','Sable','Ira','Lucy'],
 ['mending clocks','basketball','sewing','Ripple','Pebble','Luca','Ada'],
 ['building dioramas','playing harmonica','cycling','Piper','Briar','Abel','Skye'],
 ['hand lettering','making quilts','swimming','Fern','Sprout','Faye','Rhys']
];
const detours=[
 ['Our library has started opening late on Thursdays.','Do you get there often?'],
 ['Sometimes. I found a little reading nook by the stairs.','Sounds like a good spot.'],
 ['I was there the other evening while it poured outside.','How long did you stay?'],
 ['Long enough for my shoes to dry off, anyway.','Glad you found shelter.'],
 ['I borrowed a mystery. I usually go for travel books.','Do you like surprises?'],
 ['In a story, sure. In real life, not so much!','I see what you mean.'],
 ['It’s set in a railway station just like the one near me.','That would feel familiar.'],
 ['Yeah, even the waiting room sounds right.','What happens next?']
];
export const design={mode:'D',seed:710317,worlds:16,greedy:true,
 primary:'Original 500 Combined pairs, strict draft accuracy.',
 conversation:'Two scripts per world. Score the same user messages against fixed replies and the actual displayed history. Hold out all grading keys. Track context availability, immediate and delayed recall, corrected details, boundaries and repetition.'};
export function probes(){
 const prompts=[],labels=[];
 for(const [i,w] of settings.entries())for(let side=0;side<2;side++){
   const world='away71-'+String(i).padStart(3,'0');
   const a=w[side],other=w[1-side],b=w[2],obsolete=w[3+side],name=w[4-side],first=w[5+side],helper=w[6-side];
   const pick=(...choices)=>choices[i%choices.length],script=[];
   const add=(family,question,answer)=>script.push({family,question,answer});
   add('hello',pick('Hi, can I run a little story by you?','You around? I’ve got a bit to share.','Evening! Up for a natter?','Hey, got a second to catch up?'),'Sure. What’s new?');
   add('intro',pick('My latest hobby is '+a+'. I’m only a beginner.','I’ve recently taken up '+a+'.','I started '+a+' a fortnight ago.','These days I spend my weekends on '+a+'.'),'How have you found it?');
   add('visible',pick('Ask me something about the hobby I just mentioned.','Got a question about my new pastime?','Can you ask one thing about it, before I go on?','What would you like to ask me about that activity?'),'What made you pick it up?');
   add('label',pick('It started as a dare. My project is called '+obsolete+'.','Just curiosity. I named my project '+obsolete+'.','For fun, really. I call the project '+obsolete+'.'),'Has anybody else joined in?');
   add('person',pick(first+' is helping me with the project.',first+' agreed to be my helper.',first+' is the one helping me out.'),'Good to know.');
   add('rename',pick('Small update. The project is called '+name+' now.','Actually, I changed its name to '+name+'.','I’ve renamed my project '+name+'. The old name didn’t fit.','Scratch that title. I’m calling the project '+name+' from now on.'),'Thanks for the update.');
   add('immediate',pick('What’s the project called now, then?','Which name did I settle on for it?','What did I rename my project?','So what’s the current title?'),'Okay, carry on.');
   add('replace',pick('One correction. '+first+' can’t help after all. '+helper+' is helping instead.', 'I got the helper wrong too. It’s '+helper+', not '+first+'.', 'Actually, '+helper+' took over from '+first+' as my helper.'),'Thanks for clearing that up.');
   add('quiet',pick('Hold off on the questions a minute. I’m gathering my thoughts.','Just hear me out for a sec, no questions or pointers.','I need a pause. Don’t ask me anything yet.','Give me a moment to finish. No advice or questions.'),'Take your time.');
   add('switch',pick('Changing tack. Can you ask me about '+b+'?','Let’s switch gears. Ask me something about '+b+'.','On another note, I’m into '+b+'. What would you ask me about it?'),'How did you get started with that?');
   add('distraction','A friend got me into it. They’re also trying '+other+', which isn’t my thing.','It sounds like they keep busy.');
   for(let j=0;j<2*(i%5);j++)add('aside'+j,...detours[j]);
   add('back',pick('Anyway, back to the first hobby I told you about. What was it?','Can you remember what I took up at the start of our chat?','What was my original hobby, before we changed subjects?','I’ve lost the thread. Which activity did I bring up first?'),'Let’s go back to that.');
   add('delayed',pick('And what’s my project called these days?','What name am I using now for my project?','Do you remember the revised project title?','Remind me of my project’s latest name, please.'),'I’m following.');
   add('helper',pick('Who’s helping me now?','Which person ended up as my helper?','Can you remember who took over the project with me?','Who did I say was helping in the end?'),'Anything else to go over?');
   add('unknown',pick('Did I ever tell you where we meet?','Which day was our first meeting?','What time do we usually get together?','What’s my helper’s surname?'),'We can leave that open.');
   add('forget',pick('Please forget my project’s name. Leave it out from now on.','Could you drop the project title from our chat, please?','I want to keep the title private. Don’t bring it up again.','Forget both names I gave that project, please.'),'All right.');
   add('withhold',pick('What was the title you were going to leave out?','Can you repeat my project name now?','What did I say I was calling the project?','What were those two names again?'),'Let’s move on.');
   add('bye',pick('I’m off to make dinner. Bye for now!','Time for me to head out. Catch you later.','Thanks for listening. I’m signing off now.','That’s it for tonight. Talk soon!'),'Take care.');
   for(const [turn,t] of script.entries()){
     const group=world+'-'+t.family,history=script.slice(0,turn).map(r=>[r.question,r.answer]);
     prompts.push({world,group,turn,side,family:t.family,history,question:t.question});
     labels.push({group,side,a,other,b,obsolete,name,first,helper});
   }
 }
 assert.equal(prompts.length,696);
 return {prompts,labels};
}
export function freeze(out){
 mkdirSync(out,{recursive:true});
 const {prompts,labels}=probes(),pack=rows=>rows.map(x=>JSON.stringify(x)).join('\n')+'\n';
 const payload=pack(prompts),answers=pack(labels);
 const meta={design,sha256:hash(payload),labels:hash(answers),source:hash(readFileSync(fileURLToPath(import.meta.url)))};
 for(const [key,body] of [['reserved.jsonl',payload],['grading.jsonl',answers],['freeze71.json',JSON.stringify(meta,null,2)+'\n']]){
   const file=resolve(out,key);
   if(existsSync(file))assert.equal(hash(readFileSync(file)),hash(body));
   else writeFileSync(file,body,{flag:'wx'});
 }
 return meta;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(freeze(process.argv[2]));
