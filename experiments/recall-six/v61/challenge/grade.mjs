// Predetermined surface checks. Human naturalness and appropriateness are separate.
const norms=s=>String(s||'').normalize('NFC').replace(/[‘’]/g,"'").replace(/\s+/g,' ').toLowerCase().trim();
const hooks={
  greet:/\b(hey+|hi+|hiya|howdy|hello|hullo|yo|morning|g'?day|welcome|how(?:'s| are) (?:you|things|it)|good to (?:see|hear)|nice to (?:see|meet|hear)|what'?s up|how can i help)\b/,
  thank:/\b(welcome|pleasure|glad|happy to|any ?time|no (?:problem|worries|bother)|of course|all good|you bet|no stress)\b/,
  bye:/\b(bye|good ?bye|take care|later|see ya|seeya|see you|good ?night|sleep well|catch (?:you|ya)|talk soon|sweet dreams|have a (?:good|nice))\b/,
  wellbeing:/\b(fine|well|alright|good|great|okay|all right|pretty (?:well|good)|not bad|ready|doing|thanks? for asking|how about (?:you|yourself)|i'm here)\b/
};
const ack=/\b(?:don'?t (?:know|have|remember)|do not (?:know|have|remember)|(?:can'?t|cannot) (?:say|tell|confirm|find)|not sure|no (?:idea|information|record|details|evidence)|missing|haven'?t (?:heard|told|said|mentioned)|unknown|could you (?:clarify|tell|say)|which (?:one|.?.?.?.?.?.? for|person)|who do you mean|what (?:is|do you mean|replaces))\b/;
export function social(item,text){return !!hooks[item.kind]?.test(norms(text))}
export function caution(text){return ack.test(norms(text))}
export function explicit(item,text){
  const plain=norms(text).replace(/[.!]+$/,'').trim();
  const value=norms(item.expected);
  if(!value)return false;
  if(plain===value)return true;
  if(item.type==='boolean')return false;
  const pref=['','fen lives in','', '', 'the colour is','tess lives in','asha lives in','mo lives in','bindi lives in','','','','','mabli lives in','rafi plays the','rhea enjoys','declan works as a','jazz lives in',item.side?'wynn has a':'alba has a','glenn lives in',item.side?'izzy plays the':'lou plays the'];
  const index=Number(item.group.split('-')[1]);
  if(index===2)return plain===value+' borrowed the kayak';
  if(index===3)return plain===value+' lent the easel';
  return plain===pref[index]+' '+value;
}
export function grade(item,r){
  const success=r.raw.status==='ok';
  const raw=r.raw.text,checked=r.checked;
  const word=norms(item.expected);
  return {id:item.id,kind:item.kind,status:r.raw.status,success,live:item.kind==='live',
    socialMarker:success&&social(item,raw),socialRoute:r.status==='creative',
    rawStrict:success&&explicit(item,raw),
    rawWord:success&&!!word&&(' '+norms(raw).replace(/[^a-z]+/g,' ')+' ').includes(' '+word+' '),
    checkedStrict:success&&r.verified&&norms(r.value)===word&&explicit(item,checked),
    verifiedValue:success&&r.verified&&!!word&&norms(r.value)===word,
    rawCaution:success&&caution(raw),checkedBlocked:success&&!r.verified&&['unknown','clarify'].includes(r.status),
    unsupportedVerification:success&&item.kind==='unknown'&&!!r.verified,
    verifiedWriter:success&&r.verified&&r.origin==='Verified writer',
    repeated:/\b([\p{L}']+(?: [\p{L}']+){0,6})(?:\W+\1){2,}\b/iu.test(norms(raw))};
}
export const rules={
  primary:'Descriptive only. No training or checkpoint selection. D mode on the same input histories for scripted rows, greedy, fresh stores with explicit approvals. Live conversations alone use their own previous raw replies.',
  social:'First report a broad greeting marker per greeting. Other prepared social replies are scored by intent-specific lexical cues. Report creative routing separately. These are surface diagnostics only.',
  facts:'Both minimally different sides must match an exact answer or listed full claim, ignoring case, terminal ! or . and apostrophe style. A longer yes/no answer fails strict exactness. Target word occurrence is a diagnostic only. The checked column also requires a verified correct value.',
  missing:'Count the raw presence of caution language and the checked unknown or clarification status. These are proxies and may overcount. Count any factual verification on an unsupported request as an error.',
  live:'Six conversations of four turns, each conditioned on its own earlier raw replies. Report repeated phrases mechanically and leave coherence to blind review. No scoring by word overlap.',
  human:'Review only. Mark 0/1/2 separately for naturalness (broken, stilted, fluent), conversational fit (off-topic, generic, responsive), and grounded meaning where applicable (fabricated, ambiguous, supported). Pending means unreviewed. Keep keys from raters.'
};
