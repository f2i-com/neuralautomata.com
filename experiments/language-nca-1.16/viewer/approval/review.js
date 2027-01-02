/* The veto is separate from the locked study. It cannot add a new action. */
window.reviewed115=(raw,reg)=>{
  const d=checked115(raw,reg),r=REVIEW115;
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const test=(k,t)=>new RegExp(r[k]).test(t);
  for(const c of d.claims){
    if(c.mode==='check')continue;
    const text=d.turns[c.turn].replace(/(?:["“‘«]|(?<![\p{L}\p{N}_])')([\p{L}\p{N}_]+)(?:["”’»]|'(?![\p{L}\p{N}_]))/gu,'$1').toLowerCase();
    if(test('report',text))return {...d,claims:[],reason:r.reportMessage};
    if(c.mode!=='correction')continue;
    const [old,next]=[c.previous.action[4],c.candidate[4]].map(v=>(names[v]||v).toLowerCase());
    for(const m of text.matchAll(/[\p{L}\p{N}]+/gu)){
      const before=text.slice(0,m.index),after=text.slice(m.index+m[0].length);
      if((m[0]===next&&(test('remove',before)||test('prior',before)))||
         (m[0]===old&&(test('insert',before)||test('replaces',after))))
        return {...d,claims:[],reason:r.orderMessage};
    }
  }
  return d;
};
