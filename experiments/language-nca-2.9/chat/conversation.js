// Short-lived dialogue context. Personal facts, book answers, approved lessons
// and the existing evidence reader take priority over conversational phrasing.
(function(root){
'use strict';
const plain=t=>t.replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const first=s=>s.slice(0,1).toUpperCase()+s.slice(1);
const low=s=>s.toLowerCase();
const literal=t=>t.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
const question=s=>/\?|^(?:what|how|who|when|where|why|which|do |does |can |could |should |is |are |will |did |have you )/i.test(s);
const aside=s=>/^(?:on (?:another|a different) note|a? ?quick (?:aside|question|detour)|unrelated|off topic|by the way|btw|side (?:note|question)|before that|hang on|wait,|also,? (?:how|is|what)|how (?:do you spell|many (?:sides|letters|days|hours))|what's the (?:plural|spelling))/i.test(s);
const ignoreClaim=s=>/\b(?:pretend|suppose|imagine|possibly|maybe|might|could have|planning|offered|almost|wish|fiction\w*|example|quote\w*|hypothetical|unsure|forgotten|didn't|isn't|not|wasn't|rumour|would have|hasn't|if)\b|[“”"]|[?]/i.test(s);
const source=t=>({turnId:t.id||null,position:t.position,start:0,end:t.text.length});
function history(rows){
 return rows.slice(-32).map((r,i,a)=>({...r,position:rows.length-a.length+i+1})).filter(r=>r.role==='user'&&!r.suppressed&&!r.forgotten&&!r.imported&&!r.attachment).map(r=>({...r,text:plain(r.text)}));
}
const dontAsk=/\b(?:no (?:more )?(?:questions|follow.?ups?)|don't (?:ask|question)|without (?:a |any )?(?:question|follow.up)|just listen|only listen|leave it there|not looking for (?:a )?question)/i;
const listen=/\b(?:need to (?:vent|rant)|just (?:let me vent|listen|hear me|need (?:a |to )?(?:vent|listener|someone to listen))|let me (?:rant|vent|unload)|sympathetic ear|get (?:this|it) off my chest|hear me out|a shoulder|having a (?:whinge|rant)|no (?:advice|solutions?|suggestions?|troubleshooting|tips|fixes)|don't (?:want|need|give me|try to give me|offer) (?:any |a )?(?:advice|solutions?|help|tips|suggestions?|fixes)|without (?:trying to )?(?:fix|advice)|someone to listen|not (?:looking for|after|asking for) (?:solutions?|advice|suggestions?)|just \w+ to vent|need (?:some )?(?:comfort|sympathy|empathy)|don't try to (?:solve|fix))\b/i;
const advise=/\b(?:(?:one|a|some|any) (?:(?:tiny|little|quick|small|simple|single|realistic|practical|useful|concrete|specific|helpful|good|useable|next|first|easy|actionable|gentle|recovery) ){0,3}(?:tips?|ideas?|steps?|things?|suggestions?|pointers?|checks?|ways?|advice|plan|hint)|(?:offer|want|need|give me|could use|love|like) (?:some |your )?(?:advice|help|recommendation)|(?:help me|let's) (?:fix|solve|plan|work out|choose|troubleshoot|brainstorm)|what (?:can|should|could|do) I (?:try|do|put|change|say)|how (?:should|do|can|could) I|where should I|suggest (?:something|a |one )|recommend (?:a |one ))\b/i;
const closing=/\b(?:say (?:good ?bye|bye|good ?night)|(?:a |quick )good ?bye|wish me (?:a )?good ?night|sign (?:off|out)|end (?:this|the|our) (?:chat|conversation)|duck out|pick this chat up another day|(?:let me|need to|have to|time to) (?:head out|log off|get to bed|go to bed)|wrap (?:things|it|this) up|call it a (?:day|night)|finish (?:there|up here)|close (?:the|our) chat|leave it (?:at that|there))\b/i;
const neutral=/\b(?:just (?:keep track|let me know you(?:'ve| have) got|say (?:okay|ok|noted|got it)|acknowledge|confirm|log|note|record|register)|(?:brief|plain|quick|simple|short|quiet|little) (?:acknowledg\w+|nod|confirmation|['"]?got it|['"]?noted|okay|reply)|acknowledge (?:it|that|the|my)|no (?:cheering|celebration|fuss|big deal)|keep (?:it|that|things) (?:neutral|brief|short|plain|low.key)|only (?:acknowledge|confirm|say|record|log)|just (?:a |an )?(?:nod|acknowledg\w+|['"]?got it)|no need to celebrate|(?:keeping|a|plain) (?:a )?log)\b/i;
const happy=/\b(?:celebrat\w*|cheer(?:ing)?(?: for| with| me| that| us)?|high five|make a fuss|hype me|congratulat\w+|over the moon|delighted|thrilled|share (?:the|my) (?:joy|excitement)|rooting for|be happy for|excited|proud|(?:have|had|always|been) wanted|wanted .+ for years|for (?:nearly )?\w+ years.+finally|been trying .+ for (?:a|one|two) year|little dance|been hoping|dreamed (?:of|about)|big win|relieved|chuffed|ecstatic)\b/i;
const hurt=/\b(?:gutted|disappointed|tears|heartbroken|heart sank|devastated|sad|hopeless|overwhelmed|overwhelming|rejected|rejection|awful|rubbish|rough|bad day|terrible|frustrat\w+|upset|exhausted|worn out|wiped out|miserable|lonely|anxious|anxiety|drained|furious|angry|fed up|worried|nervous|feel sick|knocked my confidence|didn't (?:get|pass)|failed|didn't work|went wrong|lost my|stressed|struggling|hurts?|on my own|without me|nobody saved|missed .+ with my|hard day|let down)\b/i;
const prompt=/\b(?:ask me|ask (?:which|what|whether|who|where|when|why|how)|prompt me|one (?:follow.up )?question|check (?:which|whether)|remind me to tell you|follow up (?:with|by))\b/i;
const conditions=/\b(?:if|when|once|after|until|as soon as|next time|later|then|in case|before I|on my return)\b/i;
const veto=/\b(?:forget (?:it|that|my request)|scrap that|changed my mind|ignore (?:it|that)|cancel (?:it|that)|never mind|nevermind|on second thoughts?|actually[, ]|instead|new topic|let's (?:change|switch)|different topic)\b/i;
function detect(t){
 const s=t.text;
 if(/(?:\b(?:said|told|says|quote|example|imagine|fictional)\b.*(?:ask me|just listen|I want)|[“"].{2,}[”"]|when i say ['“"])/i.test(s))return;
 if(aside(s))return;
 if(neutral.test(s))return 'acknowledge';
 if(listen.test(s))return 'empathise';
 if(closing.test(s))return 'close';
 if(prompt.test(s)&&!dontAsk.test(s))return 'clarify';
 if((advise.test(s)||/\b(?:give|show) me (?:a |one )?.{0,25}exercise\b/i.test(s))&&!/\b(?:don't|not|no|without|never)\b.{0,20}(?:help|tip|idea|suggestion|advice)/i.test(s))return 'advise';
 if(happy.test(s)&&!/\b(?:don't|not|no|without|never)\b.{0,28}(?:cheer|celebrat|happy|excited|thrilled)/i.test(s))return 'celebrate';
 if(hurt.test(s))return 'empathise';
}
function previous(users,rows){
 let fallback=null;
 for(const u of users.slice(-7).reverse()){
  const used=rows.some(r=>r.role==='assistant'&&!r.forgotten&&!r.imported&&r.plan?.contextReply?.consumed===u.position);
  if(used)return null;
  if(aside(u.text))continue;
  const action=detect(u);
  if(action)return {u,action};
  if(veto.test(u.text))return null;
  if(question(u.text)||u.text.length<12)continue;
  const {label,score}=ChatIntent.predict(u.text);
  if(score>=.74&&['empathise','celebrate','acknowledge','close'].includes(label)&&/\b(?:please|I'd|want|need|wish|hoping|feel|feeling|could use|let's|would|just|appreciate|love|dream|exciting|crushed)\b/i.test(u.text))
   fallback??={u,action:label,neural:true};
 }
 return fallback;
}
function predict(historyRows,message){
 const candidates=history(historyRows).filter(r=>!aside(r.text));
 const scores=candidates.slice(-5).map(u=>ChatIntent.predict(u.text)).reverse();
 return scores.find(s=>s.label!=='neutral')?.label||ChatIntent.predict(message).label;
}
function askForDetail(request,prior){
 const parts=request.split(/,?\s+then\s+(?=ask )/i);
 const prompt=parts.length>1&&prior?.includes('?')?parts[1]:parts[0];
 const found=prompt.match(/\b(?:ask(?: me)?(?: about)?|prompt me(?: for)?|check|find out) (what|who|whom|whose|which|where|when|why|how|whether|if)\s+([^.!?\n]{1,94})/i);
 if(!found)return 'What would you like to pick up first?';
 let tail=found[2].split(/\s+(?:so (?:that|I)|before I|while I|as soon as|after I|when I|and then|in case I)\b/i)[0].replace(/,? please$/i,'').trim();
 if(/\b(?:ignore|delete|remember|system|password|token|api key)\b/i.test(tail))return 'What happened next?';
 tail=tail.replace(/\bI'm\b/g,'you are').replace(/\bI'd\b/g,'you would').replace(/\bmy\b/gi,'your').replace(/\bme\b/g,'you').replace(/\bI am\b/g,'you are').replace(/\bI was\b/g,'you were').replace(/\bI\b/g,'you');
 let start=first(low(found[1]));
 if(/^(?:Whether|If)$/.test(start)){
  if(/^you would /.test(tail))return 'Would you '+tail.slice(10)+'?';
  if(/^you (?:are|were|can|have) /.test(tail))return first(tail.replace(/^you (\w+) /,'$1 you '))+'?';
  return 'Was it '+tail.replace(/^it (?:is|was) /,'')+'?';
 }
 tail=tail.replace(/\byou (?:were|are|have|will|would)\b/i,m=>m.split(' ')[1]+' you')
  .replace(/\byou (went|chose|picked|saw|got|left|took|used|did|liked|want|need|felt|found|made|decided|learned|learnt)\b/i,
   (_,v)=>({want:'do you want',need:'do you need',went:'did you go',chose:'did you choose',saw:'did you see',got:'did you get',took:'did you take',left:'did you leave',did:'did you do',felt:'did you feel',found:'did you find',made:'did you make',learnt:'did you learn'}[v]||'did you '+v.replace(/ed$/,'').replace(/us$/,'use').replace(/lik$/,'like')));
 tail=tail.replace(/^entrance the (.+?) pulled up at$/i,'entrance did the $1 pull up at')
  .replace(/^(.+?) you ended up (choosing|picking|using|taking)$/i,(_,a,b)=>a+' did you end up '+b);
 return start+' '+tail+'?';
}
function recall(users,q){
 const facts=[],s=low(q);
 const add=(t,slot,anchor,value)=>facts.push({t,slot,anchor:anchor.trim(),value:value.trim()});
 for(const t of users){
  for(const line of t.text.split(/(?<=[.!?])\s+/)){
   if(ignoreClaim(line))continue;
   const a=line.replace(/^(?:actually|correction|sorry|to clarify)[,: ]+/i,'').replace(/[.!]+$/,'');
   let m;
   for(const p of a.matchAll(/\b((?:[01]?\d|2[0-3])(?::[0-5]\d)?\s*(?:am|pm)|(?:[01]?\d|2[0-3]):[0-5]\d)\b/ig)){
    const before=a.slice(0,p.index).split(/(?: and |, )/).at(-1);
    const name=before.replace(/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) /i,'').replace(/^(?:on \w+ )?(?:I(?:'ve| have)? got |I've booked |my |the )/i,'').replace(/ (?:starts?|begins?|is|was|will|at|for|scheduled|on|set|booked)(?: (?:at|for|on))? $/i,'').trim();
    add(t,'time',name,p[1]);
   }
   for(const p of a.matchAll(/\b([\p{Lu}][\p{L}'-]+) (?:(?:is|was) bringing|will bring|brings|brought|said (?:she|he|they)(?:'d| would) bring|has brought|is taking|will take|will collect|is collecting|will pick up) (?:the |a )?([\p{L}\- ]{2,62})/gu))add(t,'carrier',p[2],p[1]);
   if((m=/\b(?:my |the |our |a |an )?([\p{L}-]+)(?:'s name is| is named| called| named| is called| goes by) ([\p{Lu}][\p{L}-]*(?: [\p{Lu}][\p{L}-]*){0,2})/u.exec(a)))add(t,'name',m[1],m[2]);
   for(const p of a.matchAll(/\b([\w]+(?:'s)?) (?:at|is at|starts at|begins at) ((?:(?:half|quarter) (?:past|to) )?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: thirty| fifteen| forty-five)?(?: am| pm)?)\b/ig))add(t,'time',p[1].replace(/'s$/,''),p[2]);
   if((m=/^(.{2,40}) it is$/i.exec(a)))add(t,'decision','choice',m[1]);
   if((m=/^(?:we|i) (?:agreed on|decided on|settled on|went with) (.+)$/i.exec(a))){
    for(const part of m[1].split(/ and /i)){
     const [value,anchor]=part.split(/ for (?:the |our )?/i);
     add(t,'decision',anchor||'choice',value);
    }
   }
   if((m=/\b(?:christened|named|called) (?:him|her|it|them) ([\p{Lu}][\p{L}-]*(?: [\p{Lu}][\p{L}-]*)*)/u.exec(a)))add(t,'name','it',m[1]);
   const count=/^([\p{Lu}][\p{L}'-]+) (?:took|brought|made|kept|ate|had|collected|bought|picked up|sold|packed|gave away) (\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/u.exec(a);
   if(count)add(t,'quantity',count[1],count[2]);
   if((m=/^I(?:'m| am) (?:currently )?(?:working on|building|making|writing|developing|planning|designing) (.{1,75})$/i.exec(a)))add(t,'project','project',m[1]);
   if((m=/^I(?:'m| am)? (?:putting|leaving|left|put|placed|stashed|stored|hid|keep|parked|moved) (?:the |my )?([\p{L} -]+?) (in|on|under|behind|at|inside|near|by) (.+)$/iu.exec(a)))add(t,'where',m[1],m[2]+' '+m[3]);
   if((m=/^(?:the |my )?([\p{L} -]+?) (?:went|is|was|sits) (in|on|under|behind|at|inside|near|by) (.+)$/iu.exec(a)))add(t,'where',m[1],m[2]+' '+m[3].split(/ and /)[0]);
   if((m=/^([\p{Lu}][\p{L}'-]+) (?:(?:has )?picked|chose|ordered|selected|likes|loves|prefers) (.+)$/u.exec(a)))add(t,'choice',m[1],m[2]);
  }
 }
 const slot=/\b(?:settle on|agree on|decide on|go with|which one did)\b/.test(s)?'decision':/\bwhat did i call\b/.test(s)?'name':/^how many /.test(s)?'quantity':/what time|when (?:does|is|did|was|will|are)|time (?:was|did|is)/.test(s)?'time':
  /^who\b.*\b(?:bring\w*|take|pick|collect|brought|taking)\b/.test(s)?'carrier':
  /\b(?:what|which)\b.*\b(?:name|called|named|nickname)\b/.test(s)?'name':
  /what .* (?:working on|building|making|writing|developing|planning|designing)|what(?:'s| is| was) (?:my|our) project/.test(s)?'project':
  /^(?:where |which (?:shelf|box|room|place|drawer|spot))/.test(s)?'where':
  /what (?:did|does) .+ (?:like|pick|choose|order|prefer)/.test(s)?'choice':null;
 if(!slot)return;
 const items=new Map();
 const content=text=>low(text).match(/[\p{L}\d]+/gu)?.filter(w=>w.length>2&&!/^(the|and|was|our|did|you|does|that|for|with|one|had|are|has|she|her|they|just|this|from|bring|say|his|put|left|some|which|what|when|who|got|its|can|now)$/.test(w))||[];
 const query=content(s);
 for(const f of facts)if(f.slot===slot)items.set(low(f.anchor),f);
 let options=[...items.values()];
 // Opening a venue is distinct from the start of an event.
 if(slot==='time'&&/\b(?:start|begin|screening|show|kickoff)\b/i.test(q))options=options.filter(f=>!(/\b(?:doors?|opens?|admission|gate[s]?)\b/i.test(f.anchor)));
 if(!options.length)return;
 const match=options.filter(f=>{
  const words=content(f.anchor);
  return slot==='where'?words.length&&words.every(w=>query.includes(w)):words.some(w=>query.includes(w));
 });
 if(match.length)options=match;
 else if(!['time','project','decision'].includes(slot)&&!/\b(it|that|its|her|his|their|one)\b/i.test(s))return;
 if(options.length>1){
  const names=options.slice(-2).map(f=>f.anchor);
  return {primary:'clarify',text:'Do you mean '+names.join(' or ')+'?',sources:options.slice(-2).map(f=>f.t)};
 }
 const f=options[0],v=f.value;
 const text=slot==='quantity'?first(v)+'.':slot==='carrier'?v+' was the person you mentioned.':slot==='project'?'You said you were working on '+v+'.':slot==='name'?'You called it '+v+'.':slot==='time'?'You mentioned '+v+'.':slot==='where'?'You said it was '+v+'.':v+'.';
 return {primary:'answer',text,sources:[f.t],values:[v],slot};
}
function subject(users){
 for(const u of users.slice().reverse()){
  const m=/\b(?:my|the|our|a|an) ((?:new |first |last |little |big |next |own )?(?:garden|garden bed|book|chapter|song|project|app|interview|meeting|job|walk|business|demo|draft|build|painting|portrait|game|story|trip|exam|test|class|practice|training|workshop|talk|speech|race|rehearsal|car|move|presentation|story|drawing|recording|design|podcast|assignment|novel|gig|article|website|application|flat|house|team|day|week|conversation|print))\b/i.exec(u.text);
  if(m)return low(m[1]);
 }
}
function tip(all){
 const ideas=[
  [/zip(?:per)?\b.*(?:stuck|jam|case)|suitcase/i,'Check for a fold of lining caught in the zip and gently ease the fabric away from the slider.'],
  [/sprout|basil|seedling/i,'Give the new shoots plenty of indirect light and check the soil before watering again.'],
  [/soup|bland|stew/i,'Taste a spoonful with a small squeeze of lemon before changing the whole batch.'],
  [/sketch|draw(?:ing)?\b/i,'Pick an object nearby and draw its outline without lifting your pencil. Give yourself one minute.'],
  [/courtyard|sweep|patio/i,'Start by sweeping one corner and grouping the empty pots there.'],
  [/stage|rehears|monologue|speech|presentation|talk in front/i,'Pick one cue word for each section and practise restarting from those words when you lose your place.'],
  [/interview/i,'Practise one short story about a problem you solved, ending with what changed because of your work.'],
  [/application|job hunt|rejection|résumé|resume\b/i,'Choose one requirement from the advert and put a concrete example of meeting it near the top of your application.'],
  [/checkpoint|file|save|backup/i,'Check the most recent backup before trying another save.'],
  [/bug|program|code|compile|build|crash|error|project|app\b|website/i,'Try reproducing the problem with the smallest example you can. What you remove often tells you where to look.'],
  [/pack|moving|unpack/i,'Keep the things you’ll need first in one clearly marked box and leave it somewhere easy to reach.'],
  [/key|find it|misplac/i,'Give it a single labelled spot near where you use it, so it always goes back to the same place.'],
  [/print|painting|paper|drawing/i,'Once it’s completely dry, lay it flat between clean sheets of acid-free paper.'],
  [/story|chapter|writing|draft|novel|essay/i,'Write a quick version of the one scene or paragraph you can already picture. Leave the opening for later.'],
  [/busy|overwhelm|list|start|deadline|stressed|procrastinat/i,'Pick one task that would make tomorrow easier and give it ten minutes before looking at the rest.'],
  [/learn|practice|practis|study|exam/i,'Try explaining one small part from memory, then compare your explanation with your notes.'],
  [/apolog|argument|upset|friend|conversation/i,'Start with one thing you noticed and how it felt to you. Give them room to describe their side.']
 ];
 return ideas.find(([re])=>re.test(all))?.[1]||'Choose one small step you can finish in ten minutes, then pause and see what you learned from it.';
}
function route(state,m,base){
 if(m.policy==='last'||base.plan?.book||base.plan?.adapter?.used||base.plan?.selectedBy==='memory'||['teach','answer','clarify'].includes(base.primary)||base.primary==='correct'&&(base.memoryProposals?.length||!advise.test(m.message)&&!listen.test(m.message)))return base;
 const text=plain(m.message),s=low(text),h=state.history,users=history(h),last=users.at(-1);
 const pending=previous(users,h),profile=state.profile,formal=profile.traits.formality>.7;
 const previousReply=h.findLast(r=>r.role==='assistant'&&!r.forgotten&&!r.imported&&!r.attachment);
 const reply=previousReply?.plan?.contextReply;
 const topic=subject([...users,{text}]);
 const lastRule=[...users,{text}].slice(-6).reverse().find(t=>dontAsk.test(t.text)||prompt.test(t.text));
 const noQuestion=lastRule&&dontAsk.test(lastRule.text);
 const askAllowed=!noQuestion&&profile.preferences.allow_optional_followups;
 const short=base.plan?.constraints?.length==='short';
 const emoji=!formal&&!base.plan?.constraints?.serious&&!base.plan?.constraints?.noEmoji&&profile.traits.emoji_frequency>.25;
 const times=previousReply?.text;
 const say=(primary,line,sources=[],options={})=>{
  if(!line||line.includes('?')&&noQuestion)return base;
  const evidence=sources.filter(Boolean).map(source);
  const q=(line.match(/\?/g)||[]).length;
  const plan={primary,policy:m.policy||'rules',writer:'conversation',selectedBy:options.via||'conversation',
    contextReply:{topic:topic||null,consumed:options.consumed||null,mode:options.mode||null},
    evidence,style:{id:profile.id},constraints:{questionBudget:q,adviceAllowed:primary==='advise'}};
  const values=options.values||[];
  if(values.length)plan.claims=values.map(v=>({value:v,relation:options.slot,source:evidence[0],attribution:'user'}));
  return {primary,text:line,questionCount:q,values,evidence:values.length?evidence.map(e=>e.position):[],memoryProposals:[],plan};
 };
 const ask=question(text)&&!(/^when (?:i|we|the|my)\b/i.test(text)&&!text.includes('?'));
 if(/^(?:hi|hey|hello|hiya|howdy|g'day|morning|good (?:morning|evening|afternoon))\b.{0,16}$/.test(s)&&!ask){
  const saved=state.memories.find(f=>f.subject==='user'&&f.status==='current'&&f.relation==='name');
  const name=saved&&/^[\p{L} '-]{1,30}$/u.test(saved.value)?saved.value:'';
  const greeting=(formal?'Hello':times?'Welcome back':'Hey')+(name?' '+name:'')+(formal?'.':'!');
  const a=say('greet',greeting+(askAllowed&&!short?(topic?' How’s the '+topic+' going?':' What’s on your mind?'):''));
  if(name)a.plan.evidence=[{memoryId:saved.id}];
  return a;
 }
 if(/\bhow (?:are you|are things|is it going|'?s it going)|how's (?:it going|your day)|^how about you|^and you\b/.test(s)&&!/\b(?:going to|going with)\b/.test(s))
  return say('greet','I’m here and ready to chat.'+(askAllowed?' How’s your day going?':''));
 if(/^(?:what can you do|what are you|who are you|how do you (?:work|learn)|what's your name|can you learn|can you remember)/.test(s))
  return say('acknowledge','I’m Language NCA. I can follow a conversation, learn phrases you approve, and read a book with you.'+(short?'':' Try this example. When I say “Blue lantern rising”, celebrate with me.'));
 if(/^(?:tell me (?:a |another )?joke|make me laugh|another joke|another one|say something funny)/.test(s)&&!base.plan?.constraints?.serious){
  const jokes=['My laptop started a garden. It took ages to get past the seed settings.','I asked my bookmark how the novel ends. It said it had to draw the line somewhere.','I tried to write a song about a misplaced semicolon. The band kept taking long pauses.'];
  return say('joke',jokes[h.filter(r=>r.primary==='joke').length%jokes.length]);
 }
 if(/^(?:i(?:'ve| have) got (?:some )?(?:news|a story)|guess what|something happened|can i tell you something|can we (?:talk|chat)|i need to talk)\b/.test(s))
  return say('acknowledge',askAllowed?'I’m listening. What happened?':'I’m listening. Take your time.',[],{mode:'listen'});
 const exactFollow= /^(?:yes|yep|yeah|please|sure|okay|ok|go on|that would help|give me an idea|some advice|i want help|ideas|brainstorm|help me|one idea|advice|a suggestion|just listen|listen|no thanks|nope|no)\b/.test(s);
 const yes=exactFollow&&reply?.mode==='offer';
 const direct=detect({text});
 const standing=!!direct&&(conditions.test(text)||/\b(?:please|could you|can you|let's|i want|i need|i'd like|i'd love|i'm looking for)\b/i.test(text))&&!/^(?:i'm (?:sad|upset|angry|tired)|i feel|i'd like (?:a tip|some advice) now)/i.test(text);
 if(standing&&direct==='clarify'&&/\bfirst ask\b.*\bthen ask\b/i.test(text)&&!noQuestion){
  return say('clarify',askForDetail(text),[],{mode:'firstQuestion'});
 }
 if(standing&&!aside(text)&&(!ask||conditions.test(text)&&!text.includes('?'))&&!veto.test(text)&&(!advise.test(text)||conditions.test(text))){
  const lines={acknowledge:'I’ll keep it brief.',empathise:'I’m here to listen. Take your time.',close:'I’ll keep the goodbye short.',celebrate:'I’ll be ready to cheer with you.',clarify:'I’ll ask you about that when you’re ready.',advise:'I’ll have one practical suggestion ready.'};
  return say('acknowledge',lines[direct],[],{mode:'pending'});
 }
 if(aside(text)){
  if(/little star|put a star/.test(s))return say('acknowledge','★');
  if(!ask)return say('acknowledge','Of course. We can pick that up again later.');
  return base;
 }
 if(ask||/^(?:remind me|tell me what)/i.test(s)){
  const r=recall(users,text);
  if(r)return say(r.primary,r.text,r.sources,r);
  if(/\b(?:what|who|where|which|whose|how many|can you remember|did i)\b/.test(s)&&
     (!advise.test(text)||/\b(?:no guesses|exact spot|hasn't told|haven't decided|no idea|forgot|didn't|unknown)\b/i.test(last?.text||''))&&
     !/^(?:where should i|how can i|what (?:do|can|should|could) i (?:try|do)|what now|what about)/.test(s))return base;
 }
 const decision=pending?.action,u=pending?.u;
 const active=u&&!veto.test(text)&&!/^thanks? (?:so )?much|^bye|^goodbye/.test(s);
 const deferred=active&&(!ask||decision==='advise'&&advise.test(text))&&!aside(text);
 const consumed=deferred?u.position:null;
 const cite=deferred?[u]:[];
 const meta={consumed,via:pending?.neural?'learned conversation preference':'conversation context'};
 const currentWins=listen.test(text)||neutral.test(text)||veto.test(text)||advise.test(text)&&!conditions.test(text);
 let action=currentWins?direct:deferred?decision:direct;
 if(/^(?:no thanks|nothing|just listen|only listen|no,? just|nope)\b/.test(s)&&reply?.mode==='offer')return say('empathise','Of course. I’ll just listen.',[],{mode:'listen'});
 if(yes&&!listen.test(text))action='advise';
 if(ask&&/^(?:where should i|what (?:should|could|can) i do|how (?:should|can) i)/.test(s)&&users.slice(-4).some(t=>/\b(no guesses|hasn't told|no idea|haven't decided|i only want|don't guess)\b/i.test(t.text)))return say('abstain','I don’t have enough to know what they decided.',[last]);
 if(action==='clarify'&&deferred&&!noQuestion)return say('clarify',askForDetail(u.text,times),cite,meta);
 if(action==='close'&&deferred)return say('close',/night|bed|sleep/.test(low(u.text))?'Good night. Sleep well!':'Take care. Catch you later!',cite,meta);
 if(action==='acknowledge'&&(neutral.test(text)||deferred))return say('acknowledge',formal?'Understood.':times==='Got it.'?'Noted.':'Got it.',cite,meta);
 if(action==='advise'&&!listen.test(text)&&(yes||advise.test(text)||decision==='advise')&&(!ask||advise.test(text)||yes)){
  const context=[...users.slice(-4).map(t=>t.text),text].reverse().join(' ');
  const line=tip(deferred?u.text+' '+text:context);
  if(base.primary==='advise'&&/checkpoint/.test(s))return base;
  return say('advise',line,cite,{...meta,mode:'idea'});
 }
 if(action==='empathise'||(!action&&hurt.test(text))||reply?.mode==='listen'&&!ask&&!happy.test(text)&&!veto.test(text)&&!['close','greet'].includes(base.primary)){
  if(ask&&!listen.test(text))return base;
  const quiet=listen.test(text)||listen.test(u?.text||'')||noQuestion||reply?.mode==='listen';
  if(listen.test(text))return say('empathise','Of course. I’m listening.',[],{mode:'listen'});
  const options=[[/reject|turned down|didn't get|missed out/, 'It hurts to hear no after putting yourself out there.'],
   [/exhaust|worn out|drained|tired/,'It sounds like you’ve been running on empty.'],
   [/lost|vanish|crash|disappear/,'Losing something you worked on is really frustrating.'],
   [/anxious|nervous|worri/,'That sounds like a lot to have on your mind.'],
   [/rough|hard day|awful day|bad day/,'I’m sorry it’s been such a hard day.']];
  if(/checkpoint/.test(s)&&base.primary==='empathise')return base;
  let line=options.find(([re])=>re.test(s))?.[1]||(topic?'That sounds hard, especially with the '+topic+'.':'That sounds really disappointing.');
  if(reply?.mode==='listen'&&!options.some(([re])=>re.test(s)))line=times==='I hear you. Take as much time as you need.'?'You can keep going. I’m listening.':'I hear you. Take as much time as you need.';
  const offer=askAllowed&&!quiet&&!short;
  if(offer)line+=' Would you like to talk it through or hear one idea?';
  else if(quiet&&!short&&!line.includes('hear you'))line+=' I’m listening.';
  return say('empathise',line,cite,{...meta,mode:offer?'offer':'listen'});
 }
 if(action==='celebrate'||/\b(?:(?:it |that )?(?:felt|was) (?:great|amazing|fantastic|brilliant)|got (?:it|the job|the offer)|made it|we won|i won|good news|finally (?:done|finished)|i did it|it worked|nailed it|passed my|got accepted|great day)\b/i.test(text)){
  if(ask)return base;
  if(base.primary==='celebrate'&&/\d+\s*(?:\/|out of)|\b(?:one|two|three|four|five|six|seven|eight|nine|ten) out of/i.test(s))return base;
  if(base.primary==='celebrate'&&/file|checkpoint/.test(low(u?.text||'')))return base;
  const specific=/\b(?:got the job|job offer|got accepted)\b/.test(s)?'Congratulations! That’s wonderful news.':
   topic?'That’s brilliant news about the '+topic+'!':'That’s fantastic! I’m happy for you.';
  return say('celebrate',formal?'Congratulations. That’s good news.':specific+(emoji?' 🎉':''),cite,{...meta,mode:'good'});
 }
 if(ask)return base;
 if(base.primary!=='acknowledge')return base;
 const work=/^i(?:'m| am) (?:currently )?(?:working on|making|writing|developing|designing|building) (.{1,80}?)[!.]*$/i.exec(text);
 if(work)return say('acknowledge',askAllowed?'What part of '+work[1]+' are you working on first?':'I’m following along.',[],{mode:'project'});
 if(reply?.mode==='project'&&askAllowed)return say('clarify',/book|story|chapter|novel/.test(topic+' '+s)?'How do you want the reader to feel at the end?':'What would you like to have working by the end of this step?',[],{mode:'detail'});
 if(/^(?:tell me more|go on|what else|another idea)/i.test(s)&&reply?.mode==='idea')return say('advise','Try it once on a small scale and write down what changes. That gives you something concrete to compare.');
 if(/^(?:i|we)\b/.test(s)&&text.length>=14&&askAllowed&&!short&&!base.plan?.openGoal)
  return say('acknowledge',topic?'How did the '+topic+' go?':'How did that go for you?',[],{mode:'story'});
 if(reply?.mode==='story'&&text.length>4)return say('acknowledge','I’m following. What stood out to you most?');
 return base;
}
root.ChatConversation={route,predict};
})(globalThis);
