/* Review-time counterpart to review113.py. Does not alter the frozen model. */
window.checked113=function(report,reg){
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const change=/\breplace\s+(?:(?:a|an|in)\s+)?([^\s,.!?;:]+)\s+with\s+(?:(?:a|an|in)\s+)?([^\s,.!?;:]+)(?=[.!?,;:]?\s*$)/i;
  for(const c of report.claims){
    const text=report.turns[c.turn],tokens=text.match(/\breplace\b/gi);
    if(c.mode==='check'||!tokens)continue;
    const m=change.exec(text);
    if(c.mode==='correction'&&m&&tokens.length===1){
      const pair=[c.previous.action[4],c.candidate[4]];
      if(pair.every((v,i)=>(names[v]||v).toLowerCase()===m[i+1].toLowerCase()))continue;
    }
    return {...report,reason:'The replacement direction does not match the saved record. Restate the full fact and its new value.',claims:[]};
  }
  return report;
};
