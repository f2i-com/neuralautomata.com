/* Same veto as review114.py, after the inherited replacement check. */
window.checked114=function(raw,reg){
  const d=checked113(raw,reg);
  const doubt=/\b(?:doubt|doubts|uncertain|unsure|less (?:certain|sure|confident)|no longer (?:certain|sure|confident)|can.t (?:quite )?(?:recall|remember|be positive)|not (?:entirely |at all )?sure|not prepared to say)\b/i;
  const drop=/\b(?:drop|discard|delete|remove|forget|scratch|cross out|strike out)\s+(?:(?:a|an|the)\s+)?([^\s.,!?;:]+)/gi;
  for(const c of d.claims){
    const text=d.turns[c.turn];
    if(c.mode==='new'&&doubt.test(text))return {...d,claims:[],reason:'This sounds like doubt about a fact. No matching record was identified. Restate a complete fact to add it.'};
    if(c.mode!=='correction')continue;
    const pair=d.routes[c.turn].direction;
    if(pair&&Array.from(text.matchAll(drop)).some(m=>m[1].toLowerCase()===pair.to.toLowerCase()))
      return {...d,claims:[],reason:'The proposed value appears to be the one to remove. Restate the full fact with the intended value.'};
  }
  return d;
};
