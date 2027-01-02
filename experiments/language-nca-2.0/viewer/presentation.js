/* Display safeguard added after the locked replay. Never change the stored plan or raw draft. */
(function(root){
 root.present20=function(a,mode){
  const terminal=a.path?.at(-1);
  if(a.action==='ANSWER'&&terminal?.relation==='location'&&a.relation==='lives_in'){
   a.fallback='location_only';a.validated=a.template;
   if(mode!=='quote')a.text=a.template;
  }
  if(a.action==='UNKNOWN'&&a.reason==='relation_disagreement'){
   a.fallback='uncertain_relation';a.validated='I couldn’t verify the meaning of that question against the passage.';
   a.text=a.validated;
  }
  return a;
 };
})(globalThis);
