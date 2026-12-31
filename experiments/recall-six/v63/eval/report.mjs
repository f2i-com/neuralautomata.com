import {strict as assert} from 'node:assert';
import {digest,read,lines,json,jsonl,shuffle} from '../../eval/io.mjs';

const count=(rows,key)=>rows.filter(r=>r[key]).length;
const groups=(rows,key)=>Object.values(Object.groupBy(rows,key));
function summary(rows){
  const totals={n:rows.length,raw:count(rows,'raw'),shown:count(rows,'shown'),
    changed:count(rows,'changed'),verified:count(rows,'verified'),dropped:count(rows,'dropped')};
  const sets=groups(rows,x=>x.pair||x.group);
  if(sets.length<rows.length){
    totals.groups=sets.length;
    for(const key of ['raw','shown'])totals[key+'All']=sets.filter(g=>g.every(x=>x[key])).length;
  }
  if(rows[0]?.detail?.raw.topical!==undefined)for(const side of ['raw','shown']){
    const data=rows.map(x=>x.detail[side]);
    const openings=groups(data,x=>x.opening).sort((a,b)=>b.length-a.length);
    totals[side+'Social']={
      topical:count(data,'topical'),stale:count(data,'stale'),fresh:count(data,'fresh'),
      repeated:count(data,'repeat'),questions:count(data,'question'),openings:openings.length,
      mode:openings[0][0].opening,modeCount:openings[0].length
    };
  }
  return totals;
}
export function report({cases,contract,to,score,assess},arms=['v62','v63']){
  const results={},examples=[],grades={};
  for(const arm of arms){
    const path=to(arm+'.jsonl'),card=read(to(arm+'.contract.json'));
    const spec=contract(arm);
    assert.deepEqual(card.spec,spec);
    assert.equal(card.digest,digest(path));
    const rows=lines(path);
    const measures=[];
    let n=0;
    for(const [i,chat] of cases.entries()){
      const history=structuredClone(chat.history);
      for(const [j,test] of chat.turns.entries()){
        const r=rows[n++],question=test.question;
        assert.deepEqual([r.i,r.j,r.group,r.question,r.model],[i,j,chat.group,question,spec.model]);
        assert.deepEqual(r.supplied,history);
        assert(!r.stale&&r.raw.status==='ok'&&r.raw.text.trim());
        assert(r.ids.length<=160&&r.raw.tokens.length<=96);
        const mark=text=>chat.previous?{pass:assess(test,text)}:score(test,text,history);
        const raw=mark(r.raw.text),shown=mark(r.display);
        if(test.kind!=='context'){
          const grade={i,j,group:chat.previous?test.group:r.group,pair:test.pair,kind:chat.previous?'previous/'+test.kind:test.kind,
            raw:raw.pass,shown:shown.pass&&(!test.target||!!r.verified),verified:!!r.verified,
            changed:r.display!==r.raw.text,dropped:r.dropped>0,detail:{raw,shown}};
          measures.push(grade);
          examples.push({arm,i,j,history:r.supplied,question,text:r.display});
        }
        history.push([question,r.display]);
      }
    }
    assert.equal(n,rows.length);
    grades[arm]=measures;
    const scores={};
    const labels={
      novel:['ask','tell'],long:['corrected','other','personal'],social:['start','continue','switch'],
      priorFacts:['trio','personal','saved','pronoun','change'].map(s=>'previous/'+s)};
    for(const name of new Set(measures.map(r=>r.kind)))labels[name]=[name];
    for(const [label,kinds] of Object.entries(labels))scores[label]=summary(measures.filter(r=>kinds.includes(r.kind)));
    results[arm]={model:spec.model,total:rows.length,scored:measures.length,scores};
    jsonl(to(arm+'-grades.jsonl'),measures);
    console.log(arm,JSON.stringify(scores));
  }
  if(arms.length!==2)return;
  const transitions={};
  for(const [k,s] of Object.entries(grades.v62)){
    const t=grades.v63[k];
    assert.deepEqual([s.i,s.j,s.kind],[t.i,t.j,t.kind]);
    const item=transitions[s.kind]??={rawGains:0,rawLosses:0,shownGains:0,shownLosses:0};
    for(const key of ['raw','shown']){
      item[key+'Gains']+=!s[key]&&t[key];
      item[key+'Losses']+=s[key]&&!t[key];
    }
  }
  const keys=[];
  jsonl(to('blind.jsonl'),shuffle(examples,63739).map(({arm,i,j,...r},id)=>{
    keys.push({id,arm,i,j});return {id,...r,rating:null};
  }));
  jsonl(to('private-key.jsonl'),keys);
  json(to('results.json'),{...results,transitions});
}
