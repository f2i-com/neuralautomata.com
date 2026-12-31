import {answer,params} from '../recurrent/model.mjs';
import {question} from '../prose/read.mjs';
import {same,related,askAbout} from './board.mjs';
export {params};

export const statement=r=>r.subject+'’s '+r.relation+' is '+r.value+'.';
const norm=s=>s.replace(/’/g,"'").trim();
export function supports(output,reference){
  return !!reference&&same(output.value,reference.value)&&same(norm(output.text),norm(statement(reference)));
}
export function unknown(output){
  return output.value===null&&same(norm(output.text),"I don't know.");
}

// The unfiltered draft never writes to memory. The comparison with a current
// read is separate from the model, including on the faulty-input trials.
export function check(q,draft,supplied,current){
  if(!related(q,current)||!related(q,supplied)||!same(current?.value,supplied?.value)){
    return {kind:'clarify',text:'Please confirm this detail. '+askAbout(q),value:null,
      reason:!current?'No approved record for that question.':!supplied?'The lookup returned no record.':
        !related(q,supplied)?'The retrieved fact belongs to a different person or field.':'The retrieved fact is out of date.'};
  }
  if(!supports(draft,current)){
    return {kind:'literal',text:statement(current),value:current.value,
      reason:'The draft did not match all three details. Showing the saved record directly.'};
  }
  return {kind:'verified',text:draft.text,value:draft.value,
    reason:'The name, field and value all match the current record.'};
}

export async function reply(board,text,{fault='none',tick=async()=>{}}={}){
  const q=question(text);
  if(!q)return {kind:'unsupported',text:'Which person and detail do you mean?',
    reason:'Try “Where does Mira live?” or “What does Leo play?”'};
  const {current,previous,index,rank,copies}=await board.lookup(q);
  const supplied=fault==='missing'?null:fault==='old'?previous:current;
  const story=board.recent();
  await tick();
  const alone=answer({...q,story,record:null});
  await tick();
  const draft=supplied?answer({...q,story,record:supplied}):alone;
  const latest=await board.lookup(q);
  return {...check(q,draft,supplied,latest.current),q,current,previous,supplied,draft,alone,
    index,rank,copies,window:story.length};
}
