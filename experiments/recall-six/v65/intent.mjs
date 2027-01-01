// Policy controls conversation only. It has no write capability.
const norm=s=>s.toLowerCase().replace(/[’‘]/g,"'").trim();
const listen=/\b(?:just (?:listen|hear me out)|listen to me|let me (?:vent|talk)|i (?:only |just )?(?:need|want) to vent|no (?:advice|suggestions|tips|questions)|(?:please )?(?:don't|do not|stop) (?:ask|give|offer|suggest|asking)|hear me out)\b/;
const advise=/\b(?:give me|suggest|offer|share|could i have|can i have|i(?:'d| would) like|i want|i need|any|tell me|just)\b.{0,32}\b(?:tip|idea|suggestion|advice|step|recommendation)\b|\b(?:one (?:idea|tip|suggestion)|what (?:can|should) i (?:do|try))\b/;
const invite=/\b(?:ask (?:me|a question)|you can ask|question for me|your turn to ask)\b/;
const move=/\b(?:let's (?:switch|talk|chat|move on)|(?:can|could) we (?:switch|talk|chat)|(?:switch|change) (?:topics?|the subject)|talk about .+ instead)\b/;
const end=/^(?:bye|goodbye|gotta go|i have to go|see you|talk later|goodnight|catch you later|that.s all)\b/;
const celebrate=/\b(?:finally|i did it|success|it worked|passed my|i won|i finished|i got .+ working)\b/;
const greeting=/^(?:hey(?:a| there| mate)?|hello|hi(?: there)?|yo|g'day(?: mate)?|morning|how are you)[\s?!.,:)]*$/;
const noQuestion=/\b(?:no (?:more |follow[- ]?up )?questions|do not ask|don't ask|without (?:a |any )?questions?|no need to ask)\b/;
const goodNews=/\b(?:did it|success|passed|i won|it worked|i (?:finally )?(?:finished|made|fixed|completed|built|managed|solved)|finally.*(?:worked|done|running|ready))\b/;
function directive(s){
  let last='';
  if(goodNews.test(s)&&noQuestion.test(s)&&!/\b(?:just listen|let me vent|hear me out)\b/.test(s))return 'acknowledge';
  for(const q of norm(s).split(/[.!?;\n]+|,\s*(?:actually|instead|but)\b/).map(x=>x.trim())){
    if(!q)continue;
    if(/\b(?:never mind|you can stop listening|forget that instruction|cancel that|i changed my mind)\b/.test(q))last='cancel';
    else if(noQuestion.test(q)&&last&&['advise','switch','acknowledge'].includes(last))continue;
    else if(listen.test(q)||noQuestion.test(q)||/\b(?:be a sounding board|listen for (?:a bit|a moment)|let me get this off my chest|need someone to listen)\b/.test(q))last='listen';
    else if(invite.test(q))last='ask';
    else if(advise.test(q))last='advise';
    else if(move.test(q))last='switch';
    else if(end.test(q))last='close';
  }
  return last;
}
export function decide(t,history,opt){
  const s=norm(t.question);
  const choose=(action,source,reason,confidence=1,condition=true)=>({
    action,source,reason,confidence,condition,noQuestions:noQuestion.test(s),
    ...(['switch','ask','advise'].includes(action)?{topic:topicOf(t,action)}:{})
  });
  if(t.mode==='A'||opt.intentOff)return choose('','disabled','No conversation policy.',0,false);
  const explicit=directive(s);
  const oldIntent=t.plan.expected==='intent'||t.evidence.some(e=>e.relation==='intent');
  const frame=t.parser?.frames?.at(-1);
  if(t.status==='clarify'&&!oldIntent)return choose('clarify','reader','Resolve ambiguity before answering.',1,false);
  if(!oldIntent&&(t.status==='verified'||t.plan.type==='event'||t.plan.type==='fact'&&!explicit))
    return choose('answer','reader','Use the evidence check.',1,false);
  if(explicit&&explicit!=='cancel')return choose(explicit,'explicit','Current instruction takes precedence.');
  if(!oldIntent&&t.status!=='creative'&&frame?.request!=='social')return choose('answer','reader','Unresolved request.',1,false);
  // A listening constraint persists until an explicit change. Suggestions,
  // questions and goodbyes are one-turn actions.
  if(!explicit){
    for(const [u] of history.slice(-64).reverse()){
      const prior=directive(u);
      if(prior==='listen')return choose('listen','earlier instruction','Still listening.');
      if(prior)break;
    }
  }
  if(greeting.test(s))return choose('acknowledge','greeting','Ordinary greeting.',1,false);
  if(celebrate.test(s))return choose('acknowledge','achievement','Acknowledge the good news.');
  if(frame?.actionConfidence>=.8&&['listen','advise','ask','switch','close','acknowledge'].includes(frame.action)){
    const appropriate=frame.request==='social'&&frame.action!=='acknowledge';
    const action=frame.request==='social'?frame.action:'acknowledge';
    return choose(action,'learned','Conversation head.',frame.actionConfidence,appropriate);
  }
  return choose('acknowledge','fallback','No confident action override.',0,false);
}

// Read only a bounded topic phrase volunteered by the user. Never mine
// assistant replies for a subject. Previous writer output is used below
// only to avoid serving the same acknowledgement twice.
function topicOf(t,action){
  const s=norm(t.question);
  const frame={
    ask:/(?:ask (?:me )?(?:something |a question )?(?:about|on)|question (?:about|on)|bring up) (.+)/,
    switch:/(?:talk about|chat about|switch (?:the topic )?to|change (?:topics?|the subject) to|move on to|how about) (.+)/,
    advise:/(?:ideas?|tips?|steps?|suggestions?|recommendations?|advice) (?:on|about|for|with|to help (?:me )?with) (.+)/
  }[action];
  function literal(phrase){
    if(!phrase)return '';
    const text=phrase.split(/[.!?,;:\n]/)[0].trim().replace(/(?: instead| please| now| for a bit| for a change| today)+$/,'')
      .replace(/^(?:my |the |some |a |an |getting started (?:on|with) |improving |starting |trying )+/,'');
    if(!/^[\p{L}][\p{L}\p{M} '-]{1,47}$/u.test(text)||text.split(' ').length>5||
      /\b(?:please|me|you|it|that|this|their|him|her|them|but|your|than|for|my|i|should|instead|now|will|and|or|to)\b/.test(text))return '';
    return text;
  }
  const direct=literal(s.match(frame)?.[1]);
  if(direct||action==='switch')return direct;
  const mention=/(?:thinking about|working on|struggling with|interested in|getting into|learning|trying|started|practising|practicing|enjoy|keen on|into|challenge is|talk about|talking about|help with|stuck on|worried about) (.+?)(?: on the way| while | at | in the | today| lately| and | but |[.?!,;]|$)/;
  for(const u of [s,...t.history.slice(-3).reverse().map(([u])=>norm(u))]){
    const topic=literal(u.match(mention)?.[1]);
    if(topic)return topic;
    if(/\b(?:day|vent|listen|instead|switch|nevermind)\b/.test(u))break;
  }
  return '';
}
const words=s=>norm(s).match(/[\p{L}\p{M}]+/gu)||[];
const stem=w=>w.length>4?w.replace(/(?:ing|ed|s)$/,''):w;
const meaningful=s=>words(s).filter(w=>!['first','last','new','project','recent','latest','favourite','favorite','next','old','hobby','practice'].includes(w));
const relates=(topic,draft)=>{
  if(!topic)return true;
  const terms=meaningful(topic),actual=words(draft).map(stem);
  return (terms.length?terms:words(topic)).some(w=>actual.includes(stem(w)));
};
// Concrete examples are limited to everyday projects. An unfamiliar
// activity receives a planning suggestion rather than specialised advice.
function oneIdea(topic,rough){
  for(const [pattern,line] of [
    [/\bgarden\w*\b/,'Try marking the sunniest spot in your garden before choosing a plant.'],
    [/\b(?:photos?|photography|camera)\b/,'Try taking a photo of the same scene from two different heights.'],
    [/\b(?:draw\w*|sketch\w*|painting|art)\b/,'For '+topic+', try a quick sketch using just one colour.'],
    [/\b(?:music|guitar|piano|song\w*|singing|drums)\b/,'For '+topic+', try practising a short section slowly before speeding up.'],
    [/\b(?:cooking|recipes?|baking)\b/,'For '+topic+', try changing one ingredient in a familiar recipe and noting the difference.'],
    [/\b(?:writing|story|stories|novel)\b/,'For '+topic+', try writing one scene from another character’s point of view.'],
    [/\b(?:study\w*|learning|revision)\b/,'Try explaining one new idea in your own words.']
  ])if(pattern.test(topic))return line;
  if(topic)return 'Try setting one small goal for '+topic+' that you can finish in ten minutes.';
  return rough?'Try taking a short break somewhere quiet.':'Try picking one small step you can finish today.';
}
function acknowledge(t){
  const recent=t.history.map(([,a])=>norm(a));
  const options=['I’m here. Take your time.','I hear you.','I’m listening.','Take all the time you need. I’m here.','I’m here with you.','Go on. I’m listening.'];
  if(/\b(?:hard|bad|rough|rotten|tough|exhausting|frustrating)\b/i.test(t.question))options.unshift('That sounds hard. I’m listening.');
  if(/\b(?:worried|anxious|nervous)\b/i.test(t.question))options.unshift('I hear how much this is weighing on you.');
  if(/\b(?:tired|worn out|drained)\b/i.test(t.question))options.unshift('I hear you. There’s no rush.');
  return options.find(line=>!recent.includes(norm(line)))||options.find(line=>norm(line)!==recent.at(-1));
}

export function repair(t,raw){
  const a=norm(raw.text),q=norm(t.question),topic=t.intent.topic||'';
  const qs=(a.match(/\?/g)||[]).length;
  const advice=/\b(?:try|start by|how about|you should|you could|you might|i recommend|i suggest|consider|pick|take a|make a|write down|check the|start with|begin with)\b/;
  const repeated=t.history.slice(-4).some(([,v])=>norm(v)===a);
  if(t.action==='listen'&&(repeated||qs||advice.test(a)||!/\b(?:hear|listen|listening|take your time|here|sorry|rough|hard|go ahead|understand)\b/.test(a)||words(a).length>24))
    return acknowledge(t);
  if(t.action==='ask'&&t.intent.source==='explicit'&&(qs!==1||!relates(topic,a)||repeated))
    return topic?'What stands out to you about '+(/\bmy\b/.test(q)?'your ':'')+topic+'?':'What would you most like to talk about?';
  if(t.action==='close'&&qs)return 'Take care. Thanks for chatting.';
  if(t.action==='acknowledge'&&(celebrate.test(q)||goodNews.test(q))&&
      (qs&&t.intent.noQuestions||!/\b(?:congrats|congratulations|achievement|wonderful|celebrat\w*|nice|exciting|great|well done|proud|you did it)\b/.test(a)))
    return 'You did it! That’s worth celebrating.';
  if(t.action==='advise'){
    const scope=[q,...t.history.slice(-2).map(([u])=>norm(u))].join(' ');
    const rough=/\b(?:day|rough|tired|stress|exhausted|overwhelmed)\b/.test(scope);
    const outOfScope=!topic&&/\b(?:garden|tyre|colours|sketch|recipe|code|song|story|book|herb|plant|music|bike|ride|photo|shape)\w*\b/.test(a);
    if(!advice.test(a)||repeated||qs||!relates(topic,a)||outOfScope||a.split(/[.!?]\s+/).length>1)return oneIdea(topic,rough);
  }
  if(t.action==='switch'&&topic&&(!relates(topic,a)||t.intent.noQuestions&&qs))
    return t.intent.noQuestions?'Sure, let’s talk about '+topic+'.':'What interests you most about '+topic+'?';
  if(t.intent.noQuestions&&qs)return acknowledge(t);
  return '';
}

