/* Apply the same checks as review_study/application.py to the original evidence. */
(()=>{
const K=FINAL116.why,re=Object.fromEntries(Object.entries(FINAL116.patterns).map(([k,v])=>[k,new RegExp(v,'i')]));
const normalize=t=>t.replace(re.prefix,(m,a)=>a.padEnd(m.length))
  .replace(re.polite,(_,a,b)=>a+'.'.padEnd(b.length));
function decode(turns,reg,source='S0',year=null,events=[]){
  const norm=turns.map(normalize);
  if(turns.some((t,i)=>t!==norm[i]))Writer116.decode(turns,reg,source,year,events);
  const d=Editor116.decode(norm,reg,source,year,events);
  if(d.reason===HEADS113.why.repeated){
    for(let k=turns.length-2;k>0;k--){
      if(!re.cancel.test(turns[k])||re.fields.test(turns[k]))continue;
      const prefix=Editor116.decode(norm.slice(0,k),reg,source,year,events);
      if(prefix.claims.length!==1||prefix.claims[0].mode!=='correction')break;
      const restart=norm.map((s,i)=>i<=k?'.'.padEnd([...s].length):s);
      const newer=Editor116.decode(restart,reg,source,year,events);
      if(!newer.claims.length||newer.claims.some(a=>a.turn<=k))break;
      d.routes=[...prefix.routes,d.routes[k],...newer.routes.slice(k+1)];
      d.claims=[prefix.claims[0],...newer.claims];
      d.reason='';
      break;
    }
  }
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const show=v=>names[v]||v;
  d.turns=turns.slice();d.text=turns.join('\n');
  for(const [k,t] of turns.entries()){
    const r=d.routes[k],category=['conditional','future','belief','mention'].find(v=>re[v].test(t));
    const affected=d.claims.filter(c=>c.turn===k&&c.mode==='correction'&&c.later<=k);
    if(category&&(r.option||affected.length)){
      const state=({conditional:'hypothetical',mention:'suggestion'})[category]||'undecided';
      if(r.discussion)r.discussion.state=state;
      Object.assign(r,{commitment:category,reason:K[category],kind:'CHAT'});
      if(affected.length)d.claims=d.claims.filter(c=>!affected.includes(c));
      if(!d.claims.length&&k===turns.length-1)d.reason=K[category];
    }
    if(!k||!re.cancel.test(t))continue;
    const key=re.fields.exec(t)?.[1]?.toLowerCase(),field=({color:'colour',trust:'trusts',help:'helps',follow:'follows'})[key]||key;
    const matches=c=>c.turn<k&&(c.later??-1)<=k&&(!field||c.candidate[3]===field);
    const pending=d.claims.filter(c=>matches(c)&&c.mode!=='check');
    if(!pending.length){
      if(r.discussion?.state==='declined')Object.assign(r.discussion,{raw:'withdrawal',score:null});
      continue;
    }
    const why=pending.length>1&&!re.every.test(t)?'ambiguous':'cancel',c=pending.at(-1);
    d.claims=d.claims.filter(a=>!matches(a));
    Object.assign(r,{kind:'CHAT',reason:K[why],commitment:why});
    if(c.mode==='correction')r.discussion={origin:c.turn,from:show(c.previous.action[4]),to:show(c.candidate[4]),
      state:'declined',score:null,raw:'withdrawal'};
    if(!d.claims.length)d.reason=K[why];
  }
  d.claims.forEach((c,i)=>c.index=i);
  return d;
}
window.Final116={decode,resolve:Editor116.resolve};
window.finalReview116=(d,reg)=>{
  const turns=d.turns.map(normalize);
  if(turns.every((t,i)=>t===d.turns[i]))return reviewed116(d,reg);
  return {...reviewed116({...d,turns},reg),turns:d.turns,text:d.text};
};
})();
