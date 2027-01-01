// Ask about one missing edge. The question's anchor and all preceding
// links must be explicit, even when the graph reader could infer a pronoun.
import {same} from '../../recall-conversation/story/board.mjs';
import {personName,refuse} from '../v65/entities.mjs';

const noQuestions=/\b(?:no (?:more )?questions|(?:do not|don['’]t|never|stop) ask|just listen|forget|keep private)\b/i;
function nameIn(text,name){
  const words=text.normalize('NFC').match(/[\p{L}][\p{L}\p{M}'’-]*/gu)||[];
  const n=name.split(' ').length;
  return words.some((_,i)=>same(words.slice(i,i+n).join(' ').replace(/['’]s$/i,''),name));
}
export function missingHint(t,history){
  const {plan:p,status,reason,question:q,evidence}=t;
  if(status!=='unknown'||p.type!=='fact'||p.time!=='current'||p.polarity!=='positive'||
    p.target||!p.anchor||!p.relations?.length||p.relations.length>4||t.intent?.noQuestions||
    !nameIn(q,p.anchor)||refuse.test(q)||noQuestions.test(q)||t.action!=='answer')return;
  const m=reason.match(/^Missing (friend|city) for (.+)\.$/);
  if(!m||m[1]!==p.relations[evidence.length]||!['city','friend'].includes(p.relations.at(-1))||
    p.relations.slice(0,-1).some(k=>k!=='friend'))return;
  const [,relation,subject]=m;
  if(!personName(subject)||!/^\p{Lu}/u.test(subject)||/^(?:You|Me|I|We|People|Everyone|Nobody)$/i.test(subject))return;
  let current=p.anchor;
  for(const e of evidence){
    if(!same(current,e.subject)||e.relation!=='friend'||!e.id)return;
    if(e.source==='cell'){
      if(!e.approved||e.scope!=='durable'||!(e.revision>0&&e.revision<=t.revision))return;
    }else{
      const u=history[e.sourceTurn]?.[0];
      const exact=(s,value)=>s&&s.start>=e.start&&s.end<=e.end&&u.slice(s.start,s.end)===s.text&&same(s.text,value);
      if(!u||e.source!=='visible'||e.polarity!=='positive'||e.time!=='current'||u.slice(e.start,e.end)!==e.span||
        !exact(e.personSpan,e.subject)||!exact(e.valueSpan,e.value)||refuse.test(u))return;
    }
    current=e.value;
  }
  if(!same(current,subject))return;
  // No question while a recent request to listen is still active.
  if(history.length&&noQuestions.test(history.at(-1)[0]))return;
  return {relation,subject,cue:reason,question:relation==='city'?'Where does '+subject+' live?':'Who is '+subject+'’s friend?'};
}
