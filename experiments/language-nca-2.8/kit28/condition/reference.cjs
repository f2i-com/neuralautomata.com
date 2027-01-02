'use strict'
// Independent, intentionally small reference for one conditional chat action.
// Input is one session's ordered, committed events. No training, I/O or callbacks.
// The host must isolate the state per user + workspace + chat and commit it atomically.
const words = 'zero one two three four five six seven eight nine ten'.split(' ')
const digit = x => words.includes(x) ? words.indexOf(x) : /^\d{1,6}$/.test(x) ? Number(x) : NaN
function score(s){
  const hit=s.match(/^([a-z]+|\d{1,6})(?:(?: out of |\s*\/\s*)([a-z]+|\d{1,6}))?$/)
  if(!hit)return null
  const n=digit(hit[1]),d=hit[2]?digit(hit[2]):null
  if(!Number.isSafeInteger(n)||d!==null&&(!Number.isSafeInteger(d)||d<1||n>d))return null
  return {n,d}
}
function comparison(base,now){
  if(!base||!now)return null
  if(base.d!==null&&now.d!==null&&base.d!==now.d)return null
  // One implicit denominator is allowed only in this tightly scoped point-score fixture.
  const den=base.d??now.d
  if(den!==null&&Math.max(base.n,now.n)>den)return null
  return now.n-base.n
}
function empty(){return {rule:null,seen:[],serial:0}}
function step(state,turn){
  if(!turn || typeof turn.id!=='string'||!turn.id)throw Error('A stable turn id is required')
  const s=structuredClone(state)
  const out=(decision,evidence=[])=>({state:s,decision,status:s.rule?.status??'none',
    ask:decision==='ask',evidence,reply:decision==='ask'?'Which test slipped?':null})
  if(s.seen.includes(turn.id))return out('duplicate')
  s.seen.push(turn.id)
  if(turn.role!=='user')return out('ignored')
  const t=turn.text.normalize('NFC').toLowerCase().trim().replace(/\s+/gu,' ')
  const arm=t.match(/^the old build got (.+?)\. if the score (drops|rises), ask which test slipped\.$/)
  if(arm){
    const base=score(arm[1])
    if(!base)return out('clarify')
    s.rule={id:++s.serial,base,op:arm[2]==='drops'?'lt':'gt',source:turn.id,status:'pending',action:'ask_test'}
    return out('armed')
  }
  const r=s.rule
  if(!r||r.status!=='pending')return out('inactive')
  if(/^(cancel that reminder|forget that request|don't ask about the score)[.!]?$/.test(t)){
    r.status='cancelled';return out('cancelled')
  }
  if(/^end this task[.!]?$/.test(t)){r.status='expired';return out('expired')}
  // Strict whole-turn parsing refuses quotes, guesses, negation and unrelated numbers.
  const report=t.match(/^(?:i got|i scored|my score is|the new build got) (.+?)(?:\s*[.!😅🎉])*$/u)
  if(!report)return out('ignored')
  const now=score(report[1])
  if(!now)return out('ignored')
  const delta=comparison(r.base,now)
  if(delta===null)return out('clarify')
  const truth=r.op==='lt'?delta<0:delta>0
  if(!truth)return out('unmet')
  if(turn.questionsAllowed===false)return out('blocked')
  r.status='fired';r.trigger=turn.id
  return out('ask',[r.source,turn.id])
}
module.exports={empty,step,score,comparison}
