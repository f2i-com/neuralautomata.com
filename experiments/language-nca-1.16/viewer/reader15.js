/* Same learned pair comparator, with adapted lexical roles and support weights. */
(()=>{
'use strict';
const H=window.HEADS15;
const tagger=Reason14.unpack(H.roles),gate=Reason14.unpack(H.support);
function decodeQuestion(q,reg){
  const raw=Reason13.roles(q,reg,tagger,!!H.roles['wide.weight']);
  const support=Reason14.supportScore(raw.representations,gate);
  const d=Reason14.vote(raw,support,H.cutoff);
  const old=Reason14.decodeQuestion(q,reg);
  return {...d,oldPlan:old.plan,oldDecisions:old.decisions,oldSupport:old.support,
          oldRejected:old.rejected,oldCandidate:old.candidate,oldThreshold:old.threshold};
}
function run(options={}){
  const d=Reason13.run(options,decodeQuestion);
  d.model='1M · mixed clauses';d.checkpoint=H.role+' + '+H.gate;
  const decline=()=>({answer:'Unsupported',trace:[],reply:'The reader declined this question.'});
  if(d.rejected){d.grid=decline();d.exact=decline();}
  if(d.oldRejected)d.old=decline();
  return d;
}
window.Reason15={run,decodeQuestion};
})();
