// Source reliability is local to one topic. This ledger has no person names
// for the subjects of the facts, value strings, cell addresses or answer IDs.
// Only an explicit adjudication can add a hit or miss. A tentative answer
// records a request for a future check, never a positive training example.
const norm=s=>s.normalize('NFC').toLowerCase();
const pairKey=(topic,a,b)=>JSON.stringify([topic,...[norm(a),norm(b)].sort()]);
const key=(topic,source)=>JSON.stringify([topic,norm(source)]);
const named=(a,b)=>norm(a)!=='you'&&norm(b)!=='you'&&norm(a)!==norm(b);
// The two comparison policies reproduce 4.2 with either check interval.
export const pace=policy=>policy==='early'||policy==='frequent'?1:2;
const watches=policy=>policy==='early'||policy==='balanced';
export function emptyTrust(policy='early'){
  if(!['early','balanced','frequent','legacy'].includes(policy))throw Error('Invalid check policy');
  return {schema:1,policy,carried:0,events:[]};
}
export const copyTrust=t=>({schema:1,policy:t.policy,carried:t.carried,events:t.events.map(e=>({...e}))});

export function restoreTrust(raw,lex,turns,policy='early'){
  if(raw===undefined)return emptyTrust(policy);
  const fail=()=>{throw Error('Invalid source history')};
  if(raw?.schema!==1||!Array.isArray(raw.events)||raw.events.length>256||
     !Number.isInteger(raw.carried)||raw.carried<0||raw.carried>raw.events.length||
     raw.events.length-raw.carried>turns)fail();
  const label=x=>typeof x==='string'&&x.trim()===x&&x.length<=48&&/^[\p{L}\p{M}\p{N} '-]+$/u.test(x);
  if(raw.policy!==undefined&&!['early','balanced','frequent','legacy'].includes(raw.policy))fail();
  if(watches(policy)&&watches(raw.policy))policy=raw.policy;
  return {schema:1,policy,carried:raw.carried,events:raw.events.map((e,i)=>{
    if(!e||!label(e.topic)||(i>=raw.carried&&!lex.topics.includes(e.topic))||!label(e.a)||!label(e.b)||!named(e.a,e.b)||
       !['offer','first','second','neither'].includes(e.result))fail();
    const {a,b,topic,result}=e;
    return {a,b,topic,result};
  })};
}

function qualifies(x,y,p){
  return Math.min(x.checks,y.checks)>=3&&Math.abs(x.rate-y.rate)>=.30&&
    Math.max(x.rate,y.rate)>=.68+.14*p.loss;
}

// A run of three contradictory checks is evidence for a new leader.
// Freeze the old identity on the first miss, even while the scores move.
// The result is about feedback order, not the time the facts took place.
function observe(p,x,y,result){
  const winner=result==='first'?x:result==='second'?y:null;
  const old=p.incumbent;
  const opponent=old===x.name?y:x;
  if(old&&winner===opponent){
    p.run=(p.run||0)+1;
    if(p.run===3){
      // Restart the two discounted estimates on the three checked outcomes.
      // Keep the original match totals for inspection. Only the pair's
      // previous error penalty resets, never the stored answers.
      p.run=0;p.loss=0;p.incumbent=winner.name;
      for(const row of [x,y]){
        row.weight=1+.65+.65*.65;
        row.positive=row===winner?row.weight:0;
        row.rate=(1+row.positive)/(2+row.weight);
      }
      return {stage:'switched',topic:x.topic,from:old,to:winner.name,count:3};
    }
    return {stage:'watch',topic:x.topic,from:old,to:winner.name,count:p.run};
  }
  const cancelled=!!p.run;
  p.run=0;
  if(qualifies(x,y,p))p.incumbent=x.rate>y.rate?x.name:y.name;
  return {stage:!winner?'neither':cancelled?'cleared':'steady',topic:x.topic,from:p.incumbent,count:0};
}
function replay(t){
  const sources=new Map(),pairs=new Map();
  let latest=null;
  const get=(topic,name)=>sources.get(key(topic,name))||
    {topic,name,checks:0,hits:0,weight:0,positive:0,rate:.5};
  const pair=(topic,a,b)=>pairs.get(pairKey(topic,a,b))||{offers:0,loss:0};
  for(const {a,b,topic,result} of t.events){
    const p=pair(topic,a,b),x=get(topic,a),y=get(topic,b);
    const id=pairKey(topic,a,b);
    pairs.set(id,p);
    if(result==='offer'){p.offers++;continue}
    p.offers=0;
    // A different comparison involving either reporter can change the
    // topic estimates. Do not join streaks across that intervening check.
    if(watches(t.policy)){
      for(const [k,prior] of pairs)if(k!==id&&prior.members?.some(row=>row===x||row===y)){
        prior.run=0;prior.incumbent=null;prior.change=null;
      }
      p.members=[x,y];
      if(!p.incumbent&&qualifies(x,y,p))p.incumbent=x.rate>y.rate?x.name:y.name;
    }
    // Evaluate the PREVIOUS leader even when we asked. This lets the gate
    // learn from checks made while it is cautious. Ties have no leader.
    if(Math.min(x.checks,y.checks)>=3&&x.rate!==y.rate){
      const wrong=result!==(x.rate>y.rate?'first':'second');
      p.loss=.5*p.loss+.5*Number(wrong);
    }
    for(const row of [x,y]){
      const hit=Number(result===(row===x?'first':'second'));
      row.hits+=hit;row.checks++;
      row.positive=.65*row.positive+hit;
      row.weight=.65*row.weight+1;
      row.rate=(1+row.positive)/(2+row.weight);
      sources.set(key(topic,row.name),row);
    }
    if(watches(t.policy))latest=p.change=observe(p,x,y,result);
  }
  return {sources,get,pair,latest};
}
export const ratings=t=>Array.from(replay(t).sources.values());
export function changeStatus(t,pending){
  const {pair,latest}=replay(t);
  return pending?pair(pending.topic,...pending.choices.map(c=>c.source)).change:latest;
}
function record(t,topic,a,b,result){
  t.events.push({topic,a,b,result});
  if(result==='offer')return;
  // Compact only on explicit feedback. An ungraded suggestion must never
  // evict a check or cause a rating to move. A check resets this pair's
  // pending audit counter, so its earlier offer markers are redundant.
  const pair=pairKey(topic,a,b);
  let carried=0;
  t.events=t.events.filter((e,i)=>{
    if(e.result==='offer'&&pairKey(e.topic,e.a,e.b)===pair)return false;
    if(i<t.carried)carried++;
    return true;
  });
  const drop=Math.max(0,t.events.length-128);
  t.events.splice(0,drop);
  t.carried=Math.max(0,carried-drop);
}

export function adjudicate(t,topic,choices,value){
  const [x,y]=choices;
  if(!named(x.source,y.source)||!x.word||!y.word||norm(x.word)===norm(y.word))return;
  const result=norm(value)===norm(x.word)?'first':norm(value)===norm(y.word)?'second':'neither';
  record(t,topic,x.source,y.source,result);
  return changeStatus(t);
}

// The cutoffs are fixed design choices. Both the rates and the pair's
// error penalty change online. Scores are not calibrated probabilities.
export function recommend(t,topic,choices,previous,original){
  const [a,b]=choices.map(c=>c.source);
  if(!named(a,b))return {reason:'direct'};
  const {get,pair}=replay(t),x=get(topic,a),y=get(topic,b),p=pair(topic,a,b);
  const leader=x.rate>y.rate?0:1;
  const best=leader?y:x,threshold=.68+.14*p.loss;
  if(previous==='defer')return {reason:'defer'};
  if(p.run)return {reason:'watch',change:p.change};
  if(previous==='audit'||(!previous&&p.offers>=pace(t.policy)))return {reason:'audit'};
  if(!previous&&t.events.length>=256)return {reason:'open'};
  if(previous==='offer'&&watches(t.policy)&&(!original||norm(original)!==norm(best.name)))
    return {reason:'revisit'};
  if(Math.min(x.checks,y.checks)<3)return {reason:'new'};
  if(best.rate<threshold||Math.abs(x.rate-y.rate)<.30)return {reason:'close',threshold};
  if(previous==='ask')return {reason:'open'};
  if(!previous)record(t,topic,a,b,'offer');
  return {reason:'offer',leader,best,threshold};
}
