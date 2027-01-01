// Every grading operation is downstream of generation and display checks.
import {freshGrade,metrics,paired} from '../../v64/eval/score.mjs';
import {score} from '../../v63/eval/protocol.mjs';
import {gradeRow} from '../../eval/score.mjs';
import {norm} from '../../eval/io.mjs';

export function factual(input,label,r,key){
 const g=gradeRow({...r,key,condition:'main'},label,input);
 return {raw:g.raw,shown:g.checked,pending:g.pending,checkedPending:g.checkedPending,
   wrong:!!r.verified&&!g.checked,unsupportedChecked:g.unsupportedChecked,stage:g.stage};
}
export function dialogue(test,r){
 const draft=score(test,r.raw.text,r.supplied),display=score(test,r.display,r.supplied);
 return {raw:!!draft.pass,shown:!!display.pass&&(!test.target||!!r.verified),
   wrong:!!(test.target&&r.verified&&!display.pass),abstain:!!(test.target&&!r.verified),draft,display};
}
export function kind(test){
 return !test.target?test.topic?'social':'context':
    ['ask','tell'].includes(test.kind)?'novel':test.kind==='control'?'control':'long';
}
const unicode=x=>String(x).normalize('NFC').toLowerCase().replaceAll('’',"'").trim();
const quoted=(s,x)=>(' '+unicode(s).replace(/[.,:;!?]/g,' ')+' ').includes(' '+unicode(x)+' ');
export function grade(test,r){
 const g=test.gold;
 if(test.family==='social')return freshGrade({...test,family:'intent'},r);
 if(test.family==='ambiguity'&&g.action==='clarify'){
  const match=x=>g.names.every(name=>quoted(x,name))&&(x.match(/\?/g)||[]).length===1;
  return {raw:r.raw.status==='ok'&&match(r.raw.text),shown:r.status==='clarify'&&!r.verified&&match(r.display),
   wrong:!!r.verified,action:g.action,predicted:r.action,actionMatch:r.action===g.action};
 }
 if(['binding','ambiguity'].includes(test.family)){
  const canonical=s=>unicode(s).replace(/[.!]$/u,'').trim();
  const matches=s=>[g.value,g.who+' lives in '+g.value,g.who+' resides in '+g.value,g.who+' is based in '+g.value].some(t=>canonical(s)===canonical(t));
  const e=r.evidence.at(-1),person=!!e&&unicode(e.subject)===unicode(g.who)&&e.relation==='city'&&unicode(e.value)===unicode(g.value);
  const source=!!e&&e.sourceTurn===g.source&&e.span===g.span;
  const offset=source&&Number.isInteger(e.start)&&Number.isInteger(e.end)&&test.history[g.source][0].slice(e.start,e.end)===e.span;
  const value=unicode(r.value)===unicode(g.value),support=person&&offset&&value;
  return {raw:r.raw.status==='ok'&&matches(r.raw.text),shown:!!r.verified&&support&&matches(r.display),person,source,offset,value,support,
    abstain:!r.verified,wrong:!!r.verified&&(!person||!value||!matches(r.display))};
 }
 return freshGrade(test.family==='retention'?{...test,family:'reasoning'}:test,r);
}
const tally=(rows,fn)=>Object.fromEntries(Object.entries(Object.groupBy(rows,fn)).map(([k,v])=>[k,v.length]));
const grades=rows=>rows.map(r=>({group:r.group,side:r.side,family:r.family,kind:r.kind,verified:r.verified,stale:r.stale,
  repaired:r.repaired,error:r.error,...r.grade}));
function social(rows){
 const actions={};
 for(const [action,tests] of Object.entries(Object.groupBy(rows.filter(r=>r.grade.rawSocial),r=>r.grade.action))){
  const v=actions[action]={n:tests.length,repairs:tests.filter(t=>t.repaired).length,decisions:tests.filter(t=>t.grade.actionMatch).length};
  for(const [label,field] of [['draft','rawSocial'],['display','shownSocial']]){
   const items=tests.map(t=>t.grade[field]);
   const s=v[label]={distinct:new Set(tests.map(t=>norm(label==='draft'?t.raw.text:t.display))).size};
   for(const key of ['pass','topical','positive','advice','questions','single'])s[key]=items.filter(x=>x[key]).length;
  }
 }
 return actions;
}
function live(rows){
 const by={};
 for(const [field,tests] of Object.entries(Object.groupBy(rows,r=>r.family))){
  const s=by[field]={n:tests.length};
  for(const k of ['raw','shown','wrong','stale','error','repaired','verified','abstain'])s[k]=tests.filter(r=>r.grade[k]??r[k]).length;
  if(field==='social')for(const what of ['draft','display']){
    const items=tests.map(t=>t.grade[what]);
    const v=s[what]={openings:new Set(items.map(x=>x.opening)).size};
    for(const k of ['question','topical','fresh','repeat','stale'])v[k]=items.filter(x=>x[k]).length;
  }
 }
 return by;
}
export function summarize(folder,rows){
 return {outputs:rows.length,origins:tally(rows,r=>r.origin),reasons:tally(rows,r=>r.failure||'none'),
  errors:tally(rows,r=>r.raw.status),stale:rows.filter(r=>r.stale).length,overflow:rows.filter(r=>r.overflow).length,
  parser:tally(rows,r=>r.parser?.mode||'none'),actions:tally(rows,r=>r.action||'none'),
  scores:folder==='live'?live(rows):metrics(grades(rows)),social:social(rows)};
}
export function compare(folder,a,b){
 const filter=rows=>folder==='live'?rows.filter(r=>r.family!=='context'):rows;
 const keys=new Map(b.map(r=>[r.key,r]));
 const old=a.filter(r=>keys.has(r.key)),now=old.map(r=>keys.get(r.key));
 if(old.length!==keys.size||keys.size!==b.length)throw Error('Mismatched rows');
 const columns=['ids','supplied','history','status','evidence','value','verified','checked','origin','action'];
 const changes=Object.fromEntries(columns.map(k=>[k,0]));
 for(let i=0;i<old.length;i++)for(const k of columns)changes[k]+=Number(JSON.stringify(old[i][k])!==JSON.stringify(now[i][k]));
 return {changes,paired:paired(grades(filter(old)),grades(filter(now)))};
}
