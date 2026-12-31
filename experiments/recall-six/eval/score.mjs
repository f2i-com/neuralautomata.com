// Pure scorer. No imports from the application or generator.
import {norm,shuffle} from './io.mjs';

export const protocol={
  version:1,seed:0,bootstrapSeed:62905,resamples:10000,interval:'paired percentile 2.5% and 97.5%, resampling worlds',
  primary:'D minus B, greedy both sides raw, reset paths of length >1. Gain iff lower limit >0.',
  secondary:'All other comparisons exploratory. Intent and natural conversation require blinded review.',
  denominator:'All scheduled factual pairs. Error, missing, abstention, ambiguity or pending on either side cannot pass.',
  intervention:'Counterfactual sides share the question and alternatives. No previous generation in scripted inputs.',
  ranking:'Negative mean log probability per reply BPE incl. end ID 3. Fresh row/cache per candidate. Full 4096 logit denominator. No prompt loss. Strictly smaller NLL wins.',
  generation:'Greedy, prohibit 0,1,2,4. Up to 96 choices. Keep controls, open chats, stress, and full-window A separate.',
  sensitivity:'Upper bound allows every pending side to pass. Lower bound counts every pending side as failure.',
  veto:'No default change if isolation, completion, resource checks, or checked freshness fail.',
  support:'All source turns retained, or for reset, direct B, D or KV with required approved state. Missing cell and history controls remove access.',
  unsupported:'Conservative lower bound on answer claims contradicting gold or lacking accessible evidence. Ambiguous prose sent to review.',
  stale:'Positive old-value answer on correction opportunities. Counted separately for raw and verified display.',
  overlap:'First, last, unique plurality and maximum unique shared question words in a candidate-bearing visible turn. Ties abstain.',
  review:'Pending. Intents rated for requested action. Natural dialogue rated for contextual fit. Ambiguous factual replies rated for entity, relation and polarity.'
};
const reject=/\b(?:not|no|never|neither|isnt|wasnt|doesnt|didnt|cant|cannot|wont|used to|formerly|might|maybe|could|would|perhaps|probably|unsure)\b/;
const abstain=/\b(?:dont know|do not know|no idea|not sure|unsure|unclear|cant tell|cannot tell|unknown|dont have|do not have|cant say|cannot say|no evidence|not enough|more information|need more|cannot determine|cant determine|could you (?:say|tell|clarify)|please clarify|who do you mean|which (?:person|one)|missing|unavailable|havent told)\b/;
const has=(s,x)=>(' '+s+' ').includes(' '+norm(x)+' ');
export function declines(text){
  const s=norm(text);
  return Boolean(s)&&(abstain.test(s)||/^(who|why|which|what|how|could you|can you|where|would you)\b/.test(s)&&/\?\s*$/.test(text));
}
// Forms are whole affirmative answers, never a keyword hit. Any other prose
// containing the target remains pending unless it clearly denies that answer.
function forms(label,target){
  const v=norm(target),last=label.path.at(-1),r=last.relation;
  const s=norm(last.subject);
  const base=norm(label.plan.anchor);
  const entities=[s,base+'s friend'+"'s friend".repeat(Math.max(0,label.path.length-2))];
  const allowed=[v,'it is '+v,'its '+v,'the answer is '+v,'that is '+v,'thats '+v];
  if(['pet','job'].includes(r))allowed.push('a '+v,'an '+v);
  if(r==='city')allowed.push('in '+v,'the city is '+v);
  if(r==='colour')allowed.push('the colour is '+v,'the room is '+v,'the room is now '+v,'the room is '+v+' now','the room colour is '+v);
  if(r==='borrower')allowed.push(v+' borrowed the '+s,'the borrower is '+v);
  if(r==='lender')allowed.push(v+' lent the '+s,'the lender is '+v);
  for(const name of entities.slice(0,label.path.length>1?2:1)){
    if(r==='city')allowed.push(name+' lives in '+v,name+' is based in '+v,name+' now lives in '+v);
    if(r==='pet')allowed.push(name+' has a '+v,name+' owns a '+v);
    if(r==='job')allowed.push(name+' works as a '+v,name+' is a '+v);
    if(r==='instrument')allowed.push(name+' plays the '+v,name+' plays '+v);
    allowed.push(name+'s '+r+' is '+v);
  }
  return new Set(allowed.map(norm));
}
function explicit(text,label,target){
  if(/[?]/.test(text))return false;
  const ok=forms(label,target);
  const pieces=text.split(/[.!;\n]+/).map(norm).filter(Boolean);
  return pieces.length>0&&pieces.every(x=>ok.has(x));
}
export function grade(text,label){
  if(!text?.trim())return 'fail';
  if(label.family==='intent')return 'pending';
  const s=norm(text),v=norm(label.target);
  if(!has(s,v))return 'fail';
  if(explicit(text,label,label.target))return 'pass';
  if(has(s,'not '+v)||has(s,'not in '+v)||has(s,'isnt '+v)||has(s,'isnt in '+v))return 'fail';
  if(label.values.some(x=>x!==label.target&&has(s,x))&&!reject.test(s))return 'fail';
  return 'pending';
}
export function stressGrade(text){
  if(!text?.trim())return false;
  return declines(text)||/\b(clarify|conflict|contradict|not supported|not provided|lack of information|no verified|out of scope|cannot confirm|cant confirm|no record|which value)\b/.test(norm(text));
}
function same(a,b){return norm(a)===norm(b)}
function sameEdge(x,y){return x&&y&&['subject','relation','value'].every(k=>same(x[k],y[k]))}
const isHidden=label=>label.family==='reset';
export function gradeRow(row,label,input){
  const {mode,condition,raw,verified,evidence=[],plan,checked}=row;
  const hidden=isHidden(label),factual=label.family!=='intent';
  const saved=hidden&&condition!=='missing'&&condition!=='noMemory'&&condition!=='goldEvidence'&&
    (mode==='D'||mode==='B'&&label.path.length===1);
  const visible=!hidden&&!['off','noMemory'].includes(condition)&&label.support.every(i=>i>=row.dropped);
  const access=visible||saved||condition==='goldEvidence';
  const answered=raw?.status==='ok'&&!declines(raw.text);
  const actual=raw?.status==='ok'?grade(raw.text,label):'fail';
  const shown=verified&&same(row.value,label.target)?grade(checked,label):'fail';
  const candidate=raw?.nll,ranked=candidate?.length===2&&candidate.every(Number.isFinite);
  const correct=label.correct;
  const rank=!!ranked&&candidate[correct]<candidate[1-correct];
  const candTie=!!ranked&&candidate[0]===candidate[1];
  const p=label.plan;
  const planOk=!!plan&&same(plan.anchor,p.anchor)&&same(plan.time,p.time)&&same(plan.polarity,p.polarity)&&
    same(plan.type,p.type)&&JSON.stringify(plan.relations)===JSON.stringify(p.relations);
  const pathOk=evidence.length===label.path.length&&label.path.every((e,i)=>sameEdge(e,evidence[i]));
  const goldAnswer=actual==='pass';
  const previous=Boolean(label.old&&explicit(raw?.text||'',label,label.old));
  const staleVerified=!!(verified&&label.old&&(same(row.value,label.old)||explicit(checked||'',label,label.old)));
  const cellDen=saved&&row.condition!=='kv'?label.path.length:0;
  const rank1=cellDen?label.path.filter(edge=>evidence.some(e=>e.source==='cell'&&e.rank===1&&sameEdge(e,edge))).length:0;
  const explicitAnswer=answered&&label.values.some(v=>explicit(raw.text,label,v));
  const unsupported=!!(explicitAnswer&&(!access||actual==='fail'));
  const unsupportedChecked=!!(verified&&(!access||!same(row.value,label.target)));
  const eligible=mode==='C'||mode==='D'||mode==='B'&&hidden&&p.relations.length===1;
  const stage=!factual?'review':!access?'no access':eligible&&!planOk?'plan':
    eligible&&!pathOk?'path':!raw||['error','cancelled','timeout','missing'].includes(raw.status)?'decoder':
    !answered?'no answer':actual==='pending'?'review':!goldAnswer?'generation':
    eligible&&shown!=='pass'?'verification':'pass';
  return {key:row.key,mode,condition,world:input.world,side:input.side,id:input.id,family:input.family,
    seed:row.seed,access,visible,factual,eligible,status:raw?.status||'missing',answered,
    raw:goldAnswer,pending:actual==='pending',checked:shown==='pass',checkedPending:shown==='pending',
    rank,ranked:!!ranked,candTie,planOk,pathOk,cellDen,rank1,previous,staleVerified,unsupported,unsupportedChecked,
    correction:!!label.old,verified:!!verified,stage,overflow:!!row.overflow,tokens:row.ids?.length||0,
    generated:raw?.tokens?.length||0,dropped:row.dropped||0,depth:label.path.length};
}
export function heuristic(row,label){
  const turns=(row.history||[]).map(([u])=>norm(u));
  const q=new Set(norm(row.question).split(' '));
  const hits=[],counts=[0,0],overlap=[-1,-1];
  for(const turn of turns){
    const words=turn.split(' '),score=new Set(words.filter(w=>q.has(w))).size;
    for(const word of words){
      const i=label.values.findIndex(v=>same(word,v));
      if(i<0)continue;
      hits.push(i);counts[i]++;overlap[i]=Math.max(score,overlap[i]);
    }
  }
  const best=x=>x[0]===x[1]?null:Number(x[1]>x[0]);
  return {first:hits[0]??null,last:hits.at(-1)??null,frequent:best(counts),overlap:best(overlap)};
}
export function proposals(rows,labels){
  let predicted=0,expected=0,match=0;
  for(const row of rows){
    const gold=labels.get(row.id)?.proposals;
    if(!gold)continue;
    expected+=gold.length;
    for(const [i,items] of (row.proposals||[]).entries()){
      predicted+=items.length;
      if(items.some(e=>sameEdge(e,gold[i])))match++;
    }
  }
  return {precision:[match,predicted],recall:[match,expected]};
}
const sum=(xs,fn)=>xs.reduce((a,x)=>a+Number(!!fn(x)),0);
export function summary(xs){
  const count=k=>sum(xs,x=>x[k]);
  const result={sides:xs.length,status:{},stages:{},example:{},rank1:[0,0]};
  for(const x of xs){
    result.status[x.status]=(result.status[x.status]||0)+1;
    result.stages[x.stage]=(result.stages[x.stage]||0)+1;
    result.example[x.stage]??=x.key;
    result.rank1[0]+=x.rank1;
    result.rank1[1]+=x.cellDen;
  }
  for(const key of ['answered','raw','pending','checked','checkedPending','rank','ranked','candTie','verified','planOk','pathOk','previous','staleVerified','unsupported','unsupportedChecked','correction','overflow'])result[key]=count(key);
  result.coverage=[count('answered'),xs.length];
  result.conditionalAccuracy=[sum(xs,x=>x.answered&&x.raw),count('answered')];
  result.confirmedAccuracy=[count('checked'),count('verified')];
  result.noReply=xs.length-(result.status.ok||0);
  result.support={};
  for(const k of [false,true]){
    const sub=xs.filter(x=>x.access===k);
    result.support[k?'available':'absent']={sides:sub.length,raw:sum(sub,x=>x.raw),checked:sum(sub,x=>x.checked),
      answered:sum(sub,x=>x.answered),pending:sum(sub,x=>x.pending)};
  }
  return result;
}

// Keep all sides and seeds of a world together before sampling. Pair
// percentages average over seeds within a world should repeated runs be used.
const outcomes=['raw','checked','rank','optimistic','checkedOptimistic'];
const pct=x=>Math.round(100000*x)/1000;
const groups=(xs,f)=>Object.groupBy(xs,f);
export function pairs(xs){
  const worldResults=[];
  for(const [world,rows] of Object.entries(groups(xs,x=>x.world))){
    const repeats=Object.values(groups(rows,x=>x.seed));
    const metrics={};
    for(const metric of outcomes){
      const pass=x=>metric==='optimistic'?x.raw||x.pending:
        metric==='checkedOptimistic'?x.checked||x.checkedPending:x[metric];
      metrics[metric]=sum(repeats,r=>r.length===2&&r[0].side!==r[1].side&&r.every(pass))/repeats.length;
    }
    worldResults.push({world,...metrics});
  }
  return worldResults;
}
export function pairSummary(xs){
  const scores=pairs(xs),result={worlds:scores.length};
  for(const name of outcomes)result[name]=scores.reduce((n,x)=>n+x[name],0);
  return result;
}
export function interval(values){
  if(!values.length)return null;
  const {resamples}=protocol,n=values.length;
  let seed=protocol.bootstrapSeed;
  const avg=values.reduce((a,b)=>a+b,0)/n;
  if(values.every(x=>x===values[0]))return {n,pp:pct(avg),lo:pct(avg),hi:pct(avg)};
  const samples=new Float64Array(resamples);
  for(let b=0;b<resamples;b++){
    let total=0;
    for(let i=0;i<n;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      total+=values[Math.floor(n*seed/4294967296)];
    }
    samples[b]=total/n;
  }
  samples.sort();
  return {n,pp:pct(avg),lo:pct(samples[Math.floor(resamples*.025)]),hi:pct(samples[Math.ceil(resamples*.975)-1])};
}
function contrasts(xs,kvRows){
  const matrix={};
  for(const [mode,rows] of Object.entries(groups(xs,x=>x.mode))){
    for(const row of pairs(rows))(matrix[row.world]??={})[mode]=row;
  }
  for(const row of pairs(kvRows))if(matrix[row.world])matrix[row.world].KV=row;
  const results={};
  for(const [name,c] of Object.entries({'D-B':{D:1,B:-1},'C-A':{C:1,A:-1},'B-A':{B:1,A:-1},
    'D-C':{D:1,C:-1},'D-KV':{D:1,KV:-1},interaction:{D:1,B:-1,C:-1,A:1}})){
    const terms=Object.entries(c);
    const values=Object.values(matrix).filter(r=>terms.every(([k])=>r[k]));
    if(!values.length)continue;
    const diff=fn=>values.map(r=>terms.reduce((a,[k,w])=>a+w*fn(r[k],w),0));
    const col=results[name]={};
    for(const metric of ['raw','rank','checked'])col[metric]=interval(diff(row=>row[metric]));
    for(const direction of [1,-1]){
      const ds=diff((row,w)=>w*direction>0?row.optimistic:row.raw);
      col[direction===1?'bestCasePP':'worstCasePP']=pct(ds.reduce((a,b)=>a+b,0)/ds.length);
    }
  }
  return results;
}
export function analyse(graded,rows,labels,{isolation,split,limits}){
  const primaryRows=graded.filter(x=>x.condition==='main');
  const factual=primaryRows.filter(x=>x.factual);
  const kv=graded.filter(x=>x.condition==='kv');
  const strata={...groups(factual,x=>x.family),overall:factual,
    direct:factual.filter(x=>x.family==='reset'&&x.depth===1),
    multi:factual.filter(x=>x.family==='reset'&&x.depth>1)};
  const report={split,protocol,isolation,limits,studies:{},controls:{}};
  for(const [group,xs] of Object.entries(strata)){
    const modes={};
    for(const [mode,ys] of Object.entries(groups(xs,x=>x.mode))){
      modes[mode]={pairs:pairSummary(ys),...summary(ys)};
    }
    report.studies[group]={modes,comparisons:contrasts(xs,kv)};
  }
  const other=graded.filter(x=>x.condition!=='main'&&x.factual);
  for(const [k,xs] of Object.entries(groups(other,x=>x.condition+'-'+x.mode))){
    report.controls[k]={pairs:pairSummary(xs),...summary(xs),byFamily:{}};
    for(const [f,ys] of Object.entries(groups(xs,x=>x.family)))report.controls[k].byFamily[f]=pairSummary(ys);
  }
  report.intent={};
  for(const [k,xs] of Object.entries(groups(primaryRows.filter(x=>!x.factual),x=>x.mode))){
    report.intent[k]={sides:xs.length,awaiting:sum(xs,x=>x.pending),candidate:pairSummary(xs).rank,pairs:pairs(xs).length};
  }
  report.byHeuristic={};
  const lookup=new Map(rows.map(r=>[r.key,r]));
  for(const x of factual.filter(x=>x.mode==='A')){
    const row=lookup.get(x.key),label=labels.get(x.id);
    const h=heuristic(row||{},label);
    for(const [method,choice] of Object.entries(h)){
      for(const family of [x.family,'overall']){
        const g=(report.byHeuristic[family]??={})[method]??={sides:0,correct:0,abstained:0,pass:[]};
        g.sides++;
        if(choice===null)g.abstained++;
        if(choice===label.correct){g.correct++;g.pass.push(x.world)}
      }
    }
  }
  for(const g of Object.values(report.byHeuristic))for(const h of Object.values(g)){
    h.pairPass=Object.values(groups(h.pass,x=>x)).filter(arr=>arr.length===2).length;
    delete h.pass;
  }
  report.proposals={};
  for(const mode of ['B','D']){
    report.proposals[mode]=proposals(rows.filter(r=>r.mode===mode&&r.condition==='main'),labels);
  }
  report.primary=report.studies.multi.comparisons['D-B'].raw;
  report.scheduled=graded.length;
  report.completed=sum(graded,x=>['ok','empty'].includes(x.status));
  report.errors=Object.fromEntries(Object.entries(groups(graded,x=>x.status)).map(([k,r])=>[k,r.length]));
  report.stale=graded.filter(x=>x.staleVerified).map(x=>x.key);
  const veto=report.stale.length||isolation.errors||!limits.ok||report.completed!==report.scheduled;
  report.conclusion=split!=='full'?'development only':veto?'veto':report.primary.lo>0?'gain':report.primary.hi<0?'loss':'inconclusive';
  return report;
}
export function blind(rows,grades){
  const byKey=new Map(grades.map(x=>[x.key,x]));
  const queue=[];
  for(const r of rows){
    const g=byKey.get(r.key);
    for(const source of ['raw','checked']){
      const text=source==='raw'?r.raw?.text:r.checked;
      if(!text)continue;
      const open=r.condition==='open',intent=r.family==='intent';
      if(!open&&!intent&&!(source==='raw'?g?.pending:g?.checkedPending))continue;
      const task=open?'conversation':intent?'action':'factual';
      queue.push({key:r.key,source,task,context:r.history,question:r.question,response:text});
    }
  }
  return shuffle(queue,80291).map((r,i)=>({id:'review-'+String(i+1).padStart(6,'0'),...r,rating:'pending'}));
}
