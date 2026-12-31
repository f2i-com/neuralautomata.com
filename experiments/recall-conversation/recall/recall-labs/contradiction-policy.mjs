// Candidate memory and a comparison rule. A source has one report per
// person per logical time. A correction belongs to the person themself.
export function empty(){
  return {slots:[],watermarks:new Map(),correction:-1,discarded:0};
}

export function accept(state,entry){
  const key=entry.kind+' '+entry.source.toLowerCase();
  const seen=state.watermarks.get(key);
  if(entry.time<=(seen??-1)){
    return entry.time===seen?'Duplicate ignored. The arrival-only comparison receives it again.':
      'This source has already supplied a later claim. The older report was ignored.';
  }
  if(entry.kind==='report'&&entry.time<=state.correction)
    return 'A later direct correction blocks this old report, even if the correction is erased.';
  const reporters=state.watermarks.size-Number(state.correction>=0);
  if(entry.kind==='report'&&seen===undefined&&reporters>=32)
    throw Error('Up to 32 reporters per person. Reset before adding more.');
  state.watermarks.set(key,entry.time);
  if(entry.kind==='correct')state.correction=entry.time;
  for(const prior of state.slots){
    if((entry.kind==='correct'&&prior.time<=entry.time)||
      (prior.kind===entry.kind&&prior.source.toLowerCase()===entry.source.toLowerCase()))prior.superseded=true;
  }
  state.slots.push(entry);
  if(state.slots.length===3){
    // Prefer removing superseded claims. Never evict the latest direct
    // correction. The oldest eligible report goes first, even on late arrival.
    const removable=state.slots.filter(c=>c.superseded||c.kind==='report');
    removable.sort((a,b)=>Number(b.superseded)-Number(a.superseded)||a.time-b.time);
    const lost=removable[0];
    state.slots.splice(state.slots.indexOf(lost),1);
    state.discarded++;
    return 'Both slots were full. Discarded the claim from '+lost.source+' at time '+lost.time+'.';
  }
  return entry.kind==='correct'?'The person issued a correction. Earlier claims are superseded.':
    'A report adds evidence. Different sources can disagree.';
}

// The fixed model is a logistic estimate of whether a decoded claim will
// match a delayed resolution. The training code lives in contradiction-fit.
export function features(item,other,now){
  const agreement=other&&item.word===other.word&&item.source.toLowerCase()!==other.source.toLowerCase();
  return [1,item.score-(other?.score||0),Math.min(12,now-item.time)/12,
    Number(!!agreement),item.reliability-.5,
    ((other?.reliability??.5)-.5)*(agreement?1:-1),Number(item.kind==='correct')];
}
export const probability=(weights,x)=>1/(1+Math.exp(-weights.reduce((s,w,k)=>s+w*x[k],0)));

// The live chat uses the same two-claim decision but lets the person
// resolve a conflict. It has no synthetic source reliability histories.
export function claimStatus(candidates){
  if(candidates.some(c=>c.status==='erased'))return 'unavailable';
  const live=candidates.filter(c=>c.status==='active');
  if(!live.length)return candidates.length?'unavailable':'empty';
  return new Set(live.map(c=>c.word)).size>1?'disputed':'current';
}

export function decide(candidates,time,fit){
  const available=candidates.filter(c=>c.status==='active');
  const [a,b]=available;
  const defer={suggestion:'Defer',confidence:null};
  const status=claimStatus(candidates);
  if(status==='unavailable'||status==='empty')return {...defer,status,answer:'Unavailable'};
  if(status==='current'){
    const direct=available.find(c=>c.kind==='correct');
    const p=Math.max(...available.map(c=>probability(fit.weights,features(c,c===a?b:a,time))));
    return {status:'current',answer:a.word,confidence:p,suggestion:direct||p>=fit.threshold?a.word:'Defer'};
  }
  const pa=probability(fit.weights,features(a,b,time)),pb=probability(fit.weights,features(b,a,time));
  const confidence=Math.max(pa,pb);
  // Equal source records must not be broken by tiny rendering/backend
  // differences in two otherwise confident neural decodes.
  const tie=(a.reliability===b.reliability&&a.kind===b.kind)||Math.abs(pa-pb)<.05;
  return {status:'disputed',answer:'Disputed',confidence,
    suggestion:tie||confidence<fit.threshold?'Defer':pa>pb?a.word:b.word};
}
