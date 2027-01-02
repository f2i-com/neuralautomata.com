/* Automatic relevance checks over one speaker's saved and pending facts. */
(()=>{
'use strict';
const H=HEADS113,binder=Reason14.unpack(H.weights),router=Reason14.unpack(HEADS112.route);
const people=LNCA_DATA.people,R=H.why,why=HEADS112.reasons;
const neg=new RegExp(H.negated,'i'),edit=new RegExp(H.edit,'i'),unsafe=new RegExp(H.unsafe,'i');
const shift=(span,k)=>span&&span.map(t=>t+k);
function ctx(dense,rows,offsets,name){
  const n=rows[0].length;
  return rows.map((row,i)=>{
    const buf=new Float32Array(n*offsets.length);
    offsets.forEach((k,j)=>{if(rows[i+k])buf.set(rows[i+k],n*j);});
    return dense(name,buf,true);
  });
}
function predict(words,claim,n,model,classes){
  const dense=claim?(model||binder):router,labels=claim?(classes||H.labels):HEADS112.roles;
  const op=claim?.candidate,field=claim?H.fields.indexOf(op[3]):0;
  const w=words.map(({key,val})=>{
    let m=1;
    if(claim&&val)m=val===op[2]?2:val===op[4]?3:4;
    else if(claim&&Object.hasOwn(H.position,key)){
      const pos=H.position[key];
      m=(pos<0?n-1:pos)===claim.index?5:6;
    }
    const x=new Float32Array(460);
    x.set(Lab12.adaptedFeature(key,val?(people.includes(val)?'P0':'P2'):null));
    x[447+m]=4;x[454+field]=3;
    return dense('word',x,true);
  });
  const a=ctx(dense,w,H.local,'local'),b=ctx(dense,a,H.wide,'wide'),c=ctx(dense,b,H.far,'far');
  const pooled=new Float32Array(240);
  let start=0;
  for(const layer of [a,b,c]){
    for(const row of layer)row.forEach((x,j)=>pooled[start+j]=Math.max(pooled[start+j],x));
    start+=layer[0].length;
  }
  const z=dense('out',dense('hidden',pooled,true));
  const peak=Math.max(...z),exp=Array.from(z,x=>Math.exp(x-peak)),sum=exp.reduce((a,b)=>a+b,0);
  const scores=Object.fromEntries(labels.map((k,i)=>[k.toLowerCase(),exp[i]/sum]));
  const raw=labels[z.indexOf(peak)];
  if(!claim)return {kind:words.some(w=>w.key==='?')?'QUESTION':raw,raw,scores,reason:''};
  const tags=b.map((v,i)=>dense('mark',[...v,...c[i]]));

  const span=k=>tags.flatMap((t,i)=>1/(1+Math.exp(-t[k]))>=H.limits.token?[i]:[]);
  return {raw,scores,targets:span(0),refs:span(1),tags};
}
const U=HEADS114,cut=U.cut,linkNet=Reason14.unpack(U.link),directionNet=Reason14.unpack(U.direction);
const muted=()=>({raw:'NONE',scores:{check:0,update:0,tentative:0},targets:[],refs:[]});
function infer(words,op,index,n,pending,route,active,names){
  const [,,p,f,old]=op;
  const vals=words.flatMap((w,j)=>w.val?[j]:[]),ids=words.map(w=>w.val);
  if(!pending&&vals.length===2&&ids.includes(old)&&!ids.includes(p)&&ids[vals[0]]!==ids[vals[1]]
      &&vals.every(i=>LNCA_DATA.groups[f].includes(ids[i]))){
    const neutral=words.map(w=>w.val?{key:'perth',val:'Perth'}:w);
    const {raw,scores,tags}=predict(neutral,{candidate:['WRITE','S0','P0','city','Hobart'],index:0},1,directionNet,U.edits);
    let [a,b]=vals;
    const margin=i=>tags[i][0]-tags[i][1];
    if(margin(a)>margin(b))[a,b]=[b,a];
    const score=1/(1+Math.exp((margin(a)-margin(b))*.5));
    const ambiguous=active.filter(e=>[ids[a],ids[b]].includes(e.action[4])).length!==1;
    const decision=raw==='NONE'?'unrelated':
      scores.change+scores.tentative<cut.change||score<cut.direction||ambiguous?'unclear':
      ids[b]===old?'keep':scores.change>=cut.sure?'change':'confirm';
    const show=v=>names[v]||v;
    route.direction={from:show(ids[a]),to:show(ids[b]),saved:show(old),decision,score};
    if(['keep','unclear'].includes(decision))Object.assign(route,{kind:'CHAT',reason:decision==='keep'?U.keep:U.unclear});
    if(!['change','confirm'].includes(decision))return muted();
    return {raw,scores:{check:0,update:scores.change,tentative:scores.tentative,none:scores.none,unclear:scores.unclear},targets:[b],refs:[a]};
  }
  if(!pending){
    const result=predict(words,{candidate:op,index},n);
    if(result.scores.update+result.scores.tentative>=H.limits.edit)return result;
  }
  const {scores,refs}=predict(words,{candidate:op,index},n,linkNet,U.roles);
  const positive=scores.check+scores.block;
  if(positive>=(pending&&route.raw==='FOLLOWUP'?cut.follow:cut.check))
    return {raw:'CHECK',scores:{check:positive,update:0,tentative:0},targets:[],refs};
  if(pending&&scores.confirm>=cut.confirm&&route.raw==='FOLLOWUP')route.affirmed=true;
  return muted();
}
const address=op=>op[2]+'/'+op[3];
const date=y=>y==null?10000:y;
function decode(turns,reg,source='S0',year=null,events=[],intercept=null){
  if(!Array.isArray(turns)||turns.length<1||turns.length>12)throw Error(why.bounds);
  if(!/^S[0-3]$/.test(source))throw Error('Unknown source.');
  if(year!==null&&(!Number.isInteger(year)||year<1000||year>9999))throw Error('Use a four-digit year.');
  const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
  const lookup=new Map(Object.entries(reg).map(([k,v])=>[k.toLowerCase(),v]));
  for(const v of H.values)lookup.set(v.toLowerCase(),v);
  function description([,,p,f,v]){
    const verb={city:'lives in',job:'works as '+(v==='artist'?'an':'a'),colour:'likes'}[f]||f;
    return names[p]+' '+verb+' '+(names[v]||v);
  }
  const current=new Map(),future=new Set();
  for(const e of events.slice().sort((a,b)=>date(a.year)-date(b.year)||a.seq-b.seq)){
    if(e.action[1]!==source)continue;
    const key=address(e.action);
    if(date(e.year)>date(year)){future.add(key);continue;}
    if(e.action[0]==='RETRACT')current.delete(key);
    else current.set(key,{seq:e.seq,year:e.year,action:e.action.slice()});
  }
  const active=[...current.values()];
  const out={turns:turns.slice(),source,year,text:turns.join('\n'),claims:[],routes:[],reason:''};
  const cs=out.claims;
  let offset=0;
  for(const [turn,text] of turns.entries()){
    const words=Array.from(text.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}_\s]/gu),m=>{
      const key=m[0].toLowerCase(),start=[...text.slice(0,m.index)].length;
      return {key,val:lookup.get(key),start,end:start+[...m[0]].length,before:text.slice(0,m.index)};
    });
    if(!words.length||/[\r\n]/u.test(text)||[...text].length>180||words.length>48||words.some(w=>w.end-w.start>40))throw Error(why.bounds);
    const start=offset;offset+=[...text].length+1;
    const route=predict(words,null);
    out.routes.push(route);
    if(!out.reason&&intercept&&intercept({out,turn,start,text,route,words,active,future,reg,names,description,predict}))continue;
    if(out.reason||route.kind==='QUESTION'||unsafe.test(text))continue;
    const pending=cs.filter(c=>c.mode!=='check');
    const pair=pending.length===2&&new RegExp(H.both,'i').test(text)&&!new RegExp(H.saved,'i').test(text)&&!words.some(w=>w.val);
    const saved=pair?[]:active.filter(e=>!pending.some(c=>address(c.candidate)===address(e.action)));
    const ops=[...pending.map(c=>c.candidate),...saved.map(e=>e.action)];
    const bounds=i=>[words[i].start+start,words[i].end+start];
    const ids=words.map(w=>w.val),choices=[],checks=[];
    let unclear=false;
    for(const [index,op] of ops.entries()){
      const [,,p,f,old]=op;
      if(!names[p]||people.includes(old)&&!names[old])continue;
      const {raw,scores,targets,refs}=infer(words,op,index,ops.length,index<pending.length,route,active,names);
      const reference=refs.length?[bounds(refs[0])[0],bounds(refs.at(-1))[1]]:null;
      const related=raw==='CHECK'&&scores.check>0;
      const changes=scores.update+scores.tentative>=H.limits.edit;
      if(!related&&!changes)continue;
      if(index<pending.length){
        const c=pending[index];
        if(related&&c.status!=='HOLD'){
          Object.assign(c,{status:'ASK',raw,scores,question:'Can you confirm that '+description(op)+'?',
            reason:R.pending,reference,later:turn});
          route.kind='FOLLOWUP';
        }
        continue;
      }
      const prev=saved[index-pending.length];
      const base={turn,previous:prev,initial:'REVIEW',raw,scores,reference,cue:null,claim:[start,offset-1],
        later:-1,priorText:description(op),subject:names[p]};
      if(related){
        checks.push({...base,mode:'check',status:'ASK',candidate:op,spans:null,reason:R.check,
          question:'Is it still correct that '+description(op)+'?'});
        continue;
      }
      const values=new Map(targets.filter(i=>LNCA_DATA.groups[f].includes(ids[i])&&ids[i]!==p&&ids[i]!==old).map(i=>[ids[i],i]));
      if(values.size!==1)continue;
      const [[value,i]]=values;
      if(neg.test(words[i].before))continue;
      if(!ids.includes(p)){
        if(!ids.includes(old))continue;
        if(active.filter(e=>e.action[4]===old).length!==1){unclear=true;continue;}
      }
      if(ids.some(v=>v&&![p,old,value].includes(v)))continue;
      if(future.has(address(op))){unclear=true;continue;}
      const candidate=['WRITE',source,p,f,value],sure=scores.update>=H.limits.clear;
      const spans={person:ids.includes(p)?bounds(ids.indexOf(p)):null,value:bounds(i)};
      choices.push({...base,mode:'correction',status:sure?'REVIEW':'ASK',candidate,spans,
        reason:sure?R.edit:R.unsure,question:sure?null:'Can you confirm that '+description(candidate)+'?'});
    }
    if(unclear||choices.length>1){
      out.reason=R.ambiguous;route.kind='CORRECTION';route.reason=out.reason;continue;
    }
    if(choices.length){
      const c=choices[0];
      for(let i=cs.length-1;i>=0;i--)if(cs[i].mode==='check'&&address(cs[i].candidate)===address(c.candidate))cs.splice(i,1);
      cs.push(c);route.kind='CORRECTION';
    }else if(checks.length){
      for(const c of checks)if(!cs.some(v=>address(v.candidate)===address(c.candidate)))cs.push(c);
      route.kind='FOLLOWUP';
    }else if(route.kind==='FACT'){
      const prev=Writer110.decode(text,reg,source,year,false).claims,a=prev[0],op=a?.candidate;
      if(prev.length!==1||!op||op[0]!=='WRITE')route.reason=why.single;
      else if(cs.some(v=>address(v.candidate)===address(op)))out.reason=R.repeated;
      else if(current.has(address(op)))route.reason=R.ignored;
      else if(future.has(address(op)))route.reason=R.stale;
      else if(edit.test(text))route.reason=R.absent;
      else cs.push({mode:'new',previous:null,turn,initial:a.status,candidate:op,spans:{person:shift(a.spans.person,start),value:shift(a.spans.value,start)},
        claim:shift(a.claim,start),status:a.status,question:a.question,raw:a.raw,scores:null,cue:null,reference:null,later:-1,reason:a.reason});
    }else if(route.kind==='FOLLOWUP'&&!cs.some(c=>c.later===turn)){
      route.kind='CHAT';route.reason=R.ignored;
    }
    if(cs.length>6)out.reason=why.size;
  }
  if(out.reason)out.claims=[];
  if(!out.claims.length&&!out.reason)out.reason=out.routes.at(-1).reason||why.empty;
  out.claims.forEach((c,i)=>c.index=i);
  for(const route of out.routes)if(route.affirmed&&route.kind==='CHAT'&&!route.direction)Object.assign(route,{kind:'FOLLOWUP',reason:''});
  return out;
}
function resolve(report,replies=[]){
  return Writer110.resolve(report,replies).map((row,i)=>{
    const c=report.claims[i];
    if(c.mode==='check')return {...row,action:null,approved:false,spans:null,text:report.text};
    if(c.mode==='correction'&&row.action){
      const prev=c.previous;
      if([1,2,3].some(j=>prev.action[j]!==row.action[j])||prev.action[4]===row.action[4])throw Error('Correction no longer matches the previous event.');
      const prefix=row.text+'\nCorrects XDB #'+prev.seq+' · ';
      row.text=prefix+c.priorText+'.';
      if(row.spans.person==null)row.spans={...row.spans,person:[[...prefix].length,[...prefix].length+[...c.subject].length]};
    }
    return row;
  });
}
window.Writer114={decode,resolve};
})();
