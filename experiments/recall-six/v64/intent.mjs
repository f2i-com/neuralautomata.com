// Policy controls conversation only. It has no write capability.
const norm=s=>s.toLowerCase().replace(/[’‘]/g,"'").trim();
const listen=/\b(?:just (?:listen|hear me out)|listen to me|let me (?:vent|talk)|i (?:only |just )?(?:need|want) to vent|no (?:advice|suggestions|tips|questions)|(?:please )?(?:don't|do not|stop) (?:ask|give|offer|suggest|asking)|hear me out)\b/;
const advise=/\b(?:give me|suggest|offer|share|could i have|can i have|i(?:'d| would) like|i want|i need|any|tell me|just)\b.{0,32}\b(?:tip|idea|suggestion|advice|step|recommendation)\b|\b(?:one (?:idea|tip|suggestion)|what (?:can|should) i (?:do|try))\b/;
const invite=/\b(?:ask (?:me|a question)|you can ask|question for me|your turn to ask)\b/;
const move=/\b(?:let's (?:switch|talk|chat|move on)|(?:can|could) we (?:switch|talk|chat)|(?:switch|change) (?:topics?|the subject)|talk about .+ instead)\b/;
const end=/^(?:bye|goodbye|gotta go|i have to go|see you|talk later|goodnight|catch you later|that.s all)\b/;
const celebrate=/\b(?:finally|i did it|success|it worked|passed my|i won|i finished|i got .+ working)\b/;
const greeting=/^(?:hey(?:a| there| mate)?|hello|hi(?: there)?|yo|g'day(?: mate)?|morning|how are you)[\s?!.,:)]*$/;
function directive(s){
  let last='';
  for(const q of norm(s).split(/[.!?;\n]+|,\s*(?:actually|instead|but)\b/).map(x=>x.trim())){
    if(!q)continue;
    if(listen.test(q))last='listen';
    else if(invite.test(q))last='ask';
    else if(advise.test(q))last='advise';
    else if(move.test(q))last='switch';
    else if(end.test(q))last='close';
    else if(/\b(?:never mind|you can stop listening|forget that instruction|cancel that|i changed my mind)\b/.test(q))last='cancel';
  }
  return last;
}
export function decide(t,history,opt){
  const s=norm(t.question);
  const choose=(action,source,reason,confidence=1,condition=true)=>({action,source,reason,confidence,condition});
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

export function repair(t,raw){
  const a=norm(raw.text);
  const qs=(a.match(/\?/g)||[]).length;
  const advice=/\b(?:try|start by|how about|you should|you could|you might|i recommend|i suggest|consider|pick|take a|make a|write down|check the)\b/;
  const q=norm(t.question);
  const item=q.match(/(?:ask me (?:something |a question )?(?:about|on) |question about )(.+?)[?.!]*$/)?.[1]?.replace(/^my /,'your ');
  if(t.action==='listen'&&(qs||advice.test(a)||!/\b(?:hear|listen|listening|take your time|here|sorry|rough|hard|go ahead|understand)\b/.test(a)||a.split(' ').length>24))
    return /rough|rotten|bad day|tough|hard day/.test(q)?'That sounds hard. I’m listening.':'I’m listening. Take your time.';
  if(t.action==='ask'&&t.intent.source==='explicit'&&(qs!==1||item&&!item.split(' ').some(w=>w.length>3&&w!=='your'&&a.includes(w))))
    return item?'What stands out to you about '+item+'?':'What would you most like to talk about?';
  if(t.action==='close'&&qs)return 'Take care. Thanks for chatting.';
  if(t.action==='acknowledge'&&celebrate.test(q)&&!/\b(?:congrats|congratulations|achievement|wonderful|celebrat\w*|nice|exciting|great|well done|proud|you did it)\b/.test(a))
    return 'You did it! That’s worth celebrating.';
  if(t.action==='advise'){
    const topic=[t.question,...t.history.slice().reverse().map(([u])=>u)].join(' ').toLowerCase();
    const offTopic=['garden','tyre','colours','sketch','recipe','batch','shot','code','song','story','walk','book','herb','plant','page','music','bike','pot','ride','light','photo','shape'].some(w=>a.includes(w)&&!topic.includes(w));
    if(!advice.test(a)||qs||offTopic||a.split(/[.!?]\s+/).length>1)
      return /day|rough|tired|stress/.test(topic)?'Try taking a short break somewhere quiet.':'Try picking one small step you can finish today.';
  }
  if(t.action==='switch'&&/\bmusic\b/.test(q)&&!/\b(?:music|listen\w*|songs?|artists?|bands?)\b/.test(a))
    return 'Sure. What music have you been listening to?';
  return '';
}
