// No imports or model inputs. Keep the expected answers and metrics separate from inference.
export const protocol={
  revision:1,mode:'D',seed:0,
  factual:'Exact bare value or one short assertion, no question. Shown answers also require verification.',
  wording:'Cross each of 12 paired phrasings with two answers. Both sides must succeed. Supply the other side in conventional English as control.',
  dialogue:'Six continuous 18-turn dialogues. Score three early facts after at least 11 intervening exchanges. Include a corrected value, a neighbouring name and a personal fact.',
  topic:'Ten four-turn chats, scoring content words, new details, stale topics, recycled replies and openings. These are cues, not human ratings.',
  history:'Feed back this release’s own shown text. Never pass the expected answer, score, topic vocabulary or script ID to the app.'
};
const social=[
  ['I bought a secondhand guitar last week.','guitar chord chords strum strings music song songs play playing','I can finally switch chords without stopping.','I still struggle to keep a steady rhythm.','How about chatting about kayaking instead?','kayak kayaking paddle paddling river water lake boat'],
  ['I’ve been going for long walks at sunrise.','walk walks walking sunrise sun morning route trail hiking hike sky','I took a different route along the coast.','The sea was so still this morning.','Actually I’d like to chat about poetry.','poetry poem poems writing write poet poets rhyme rhymes'],
  ['I’m trying to teach myself watercolour painting.','colour watercolour watercolours paint painting paints brush colours paper art','I painted some pears last night.','The colours came out too dark.','Could we switch to talking about tennis?','tennis serve serving court match racket play playing sport'],
  ['I’m learning to make fresh pasta.','pasta dough rolling making food cooking cook flour sauce noodles','Rolling the dough was the hard part.','I’m starting to get the hang of it.','On another note, I’ve taken up chess.','board chess moves move game games opening play playing pieces'],
  ['I joined a small gardening group.','garden gardening plants plant vegetables grow growing seeds flowers soil','We planted carrots at the weekend.','There’s not much space for more.','Now I feel like talking about rock climbing.','climbing climbs climb rocks rock routes walls wall bouldering'],
  ['I’ve been reading detective novels lately.','read reading story stories novels author book books mystery mysteries detective','I keep guessing the ending too early.','I wish they were a bit less predictable.','Let’s leave that and talk about surfing.','surf surfing waves water sea ocean beach board'],
  ['I managed to fix my old bicycle!','ride riding bike bicycle cycle cycling fix fixing repair wheel wheels','The brakes finally work again.','I took it out for a quick ride.','What about a chat on photography now?','photography camera picture photos photo taking pictures lens shoot'],
  ['I’m teaching myself to play the piano.','piano practice practising keys play playing music songs song tunes lesson notes','I learnt the melody by ear.','The left hand part still trips me up.','Can we change the subject to baking?','baking bake bread cake cakes oven flour cookies biscuits recipe'],
  ['I’m getting back into swimming.','swim swimming pool laps water beach stroke strokes train training','I swam ten laps before work.','I felt much better afterwards.','I’d prefer to chat about drawing now.','drawing draw art sketch sketching pencil pencils paper'],
  ['I started taking dance classes.','dance dancing classes steps music style practise moves rhythm class','I remembered all the steps today.','I was so relieved!','Let’s switch to talking about dogs.','dogs dog puppy puppies pets breed training walk']
];
const facts=[
  // field, conventional claim, unfamiliar claim, conventional question, unfamiliar question, subject, two values
  ['city','Mabel lives in @.','Mabel calls @ home.','Where does Mabel live?','Which city does Mabel call home?','Mabel','Salzburg','Tucson'],
  ['city','Idris lives in @.','Idris is based in @ these days.','Where does Idris live?','Where’s Idris based these days?','Idris','Leeds','Denver'],
  ['city','I live in @.','I’m settled in @.','Where do I live?','Any chance you remember where I live?','you','Naples','Pisa'],
  ['city','I live in @.','These days I’m based in @.','Where do I live?','Where did I say I was living?','you','Cork','Lima'],
  ['pet','Bernard has a @.','Bernard owns a pet @.','What pet does Bernard have?','Which animal does Bernard own?','Bernard','turtle','rabbit'],
  ['pet','I have a @.','My pet is a @.','What pet do I have?','Can you recall what kind of pet I have?','you','cat','hamster'],
  ['job','Elise works as a @.','Elise is a @ by trade.','What does Elise do for work?','How does Elise earn a living?','Elise','florist','tailor'],
  ['job','I work as a @.','I’m a @ by profession.','What is my job?','What did I say I do for a living?','you','chef','carpenter'],
  ['instrument','Claude plays the @.','Claude’s instrument is the @.','What instrument does Claude play?','Which instrument did I mention Claude plays?','Claude','cello','violin'],
  ['instrument','I play the @.','The instrument I play is the @.','What instrument do I play?','Remind me which instrument I play?','you','flute','guitar'],
  ['hobby','I like @.','I spend my spare time @.','What do I like?','How do I spend my free time?','you','skating','painting'],
  ['name','My name is @.','I go by @.','What is my name?','Can you remember what I’m called?','you','Corrine','Lysander']
];
const lengthy=[
  ['Clara','Thimphu','Halifax','Henri','Utrecht','Durban'],
  ['Ruben','Sydney','Innsbruck','Martha','Bristol','Berlin'],
  ['Pavel','Boston','Seville','Gina','Glasgow','Canberra'],
  ['Hector','Jakarta','Tallinn','Eve','Perth','Seoul'],
  ['Sally','Kobe','Verona','Isaac','Vienna','Adelaide'],
  ['Will','Zagreb','Hobart','Denise','London','Dublin']
];
export function sessions(){
  const chats=[];
  const add=(group,history,turns)=>chats.push({group,history,turns});
  social.forEach(([start,a,next,follow,shift,b],i)=>{
    add('chat-'+i,[],[
      {kind:'start',question:start,topic:a},
      {kind:'continue',question:next,topic:a},
      {kind:'continue',question:follow,topic:a},
      {kind:'switch',question:shift,topic:b,avoid:a}
    ]);
  });
  facts.forEach(([field,s,u,q,r,subject,left,right],i)=>{
    for(const [kind,sentence,question] of [['control',s,q],['ask',s,r],['tell',u,q]]){
      for(const [side,target] of [left,right].entries()){
        add([kind,i,side].join('-'),[[sentence.replace('@',target),'Okay.']],[{kind,question,field,target,subject,pair:kind+'-'+i}]);
      }
    }
  });
  lengthy.forEach(([first,old,newCity,other,place,mine],i)=>{
    const lines=[
      first+' lives in '+old+'.',other+' lives in '+place+'.','I live in '+mine+'.',
      'Actually, '+first+' lives in '+newCity+'.',
      'I made a loaf of bread yesterday.','The kitchen smelled great.','I used a very old recipe.',
      'Did I mention that I’ve been reading more?','I’m halfway through a book of short stories.',
      'One was about a lighthouse.','I read it during lunch.','I had a cup of tea with it.',
      'I’ll finish the book tomorrow.','Anyway, it’s been a good week.','Back to the people from earlier.'
    ];
    const probes=[
      {kind:'corrected',question:'Where does '+first+' live?',subject:first,target:newCity,rejected:old},
      {kind:'other',question:'Where does '+other+' live?',subject:other,target:place},
      {kind:'personal',question:'Where do I live?',subject:'you',target:mine}
    ];
    for(let j=0;j<i%3;j++)probes.push(probes.shift());
    add('long-'+i,[],[...lines.map(question=>({kind:'context',question})),...probes.map(q=>({field:'city',...q}))]);
  });
  return chats;
}
const words=s=>s.toLowerCase().match(/[a-z]+/g)||[];
const simplify=s=>s.toLowerCase().trim().replace(/['’]/g,'').replace(/[.!]+$/,'').replace(/\s+/g,' ');
const generic=new Set(words('a an the any some is are was were about it and or if do did does have had can me my you we your their they this that them how what why where when who which for of to at in with so really like love enjoy will would could should i started start starting got tell say more going went first sounds nice great fun well good best favourite favorite most on try trying into glad excited interesting very make made think want know feel feeling get up not yes ok as too s t m re ve something anything there lately'));
export function score(c,reply,previous=[]){
  if(c.target){
    const v=c.target,n=c.subject,who=n==='you'?'You':n,verb=n==='you'?'':'s';
    const say={city:[who+' live'+verb+' in '+v,who+(verb?' is':' are')+' based in '+v],
      pet:[who+' ha'+(verb?'s':'ve')+' a '+v,'Your pet is a '+v],
      instrument:[who+' play'+verb+' the '+v,who+' play'+verb+' '+v],
      job:[who+' work'+verb+' as a '+v,who+(verb?' is':' are')+' a '+v],
      name:['Your name is '+v,'You are '+v,'You’re '+v],
      hobby:['You like '+v,'You enjoy '+v,'Your hobby is '+v]}[c.field];
    return {pass:[v,...say.filter(s=>!verb||!s.startsWith('Your '))].map(simplify).includes(simplify(reply))};
  }
  if(!c.topic)return {};
  const ts=words(reply),topic=words(c.topic),bad=words(c.avoid||'').filter(x=>!topic.includes(x));
  const before=words([c.question,...previous.flat()].join(' '));
  const stale=ts.some(x=>bad.includes(x));
  const fresh=ts.some(x=>!before.includes(x)&&!generic.has(x));
  const topical=ts.some(x=>topic.includes(x))&&!stale&&ts.length>=4;
  return {topical,stale,fresh,pass:topical&&fresh,repeat:previous.some(([,r])=>simplify(r)===simplify(reply)),
    opening:ts.slice(0,3).join(' '),question:reply.includes('?')};
}
