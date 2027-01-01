// A post-study display pass. Keep original reader actions, drafts and proofs.
import {finish as checked} from './chat.mjs';
import {claims} from '../v65/memory.mjs';
import {clauses,refuse} from '../v65/entities.mjs';

const ending=/\b(?:bye|goodbye|goodnight|see you(?: later| soon)?|take care|talk soon|catch you later|have to go|gotta go|signing off)\b/i;
const ask=/\b(?:ask me|ask (?:one|a|another) question|you can ask|question for me)\b/i;
const noAdvice=/\b(?:no (?:more )?(?:tips|ideas|advice|suggestions)|(?:do not|don['’]t|without) (?:give|offer|giving|offering)(?: me)? (?:any )?(?:tips|advice|suggestions))\b/i;
const veto=/\b(?:stop|cancel|just listen|only listen|let me finish|never mind|no (?:more )?questions|(?:don['’]t|do not|never|avoid|stop|not|without) (?:\w+ ){0,3}ask(?:ing)?|no need to ask)\b/i;
const singleQuestion=/^(?:what|how|when|where|which|why|who|have you|did you|do you|is there|are you|would you)[^.!?;\n]{1,155}\?$/i;
const suggestion=/\b(?:should|could try|why not|why don['’]t|how about|consider|you tried|you try|you thought about|you considered|recommend\w*|suggest\w*|advice|tips?|ideas?)\b/i;

export function display(t,raw,result){
  if(t.mode==='A'||t.status!=='creative'||result.stale||result.verified||raw.status!=='ok')return result;
  const q=t.question;
  if(t.action==='listen'&&result.origin==='Instruction repair'&&ask.test(q)&&noAdvice.test(q)&&
     !veto.test(q)&&!t.intent?.noQuestions&&singleQuestion.test(raw.text)&&!suggestion.test(raw.text)){
    return {...result,checked:raw.text,origin:'Requested question',failure:'You asked for a question without advice.'};
  }
  if(t.action==='close'&&result.origin==='Generated conversation'&&!ending.test(raw.text)&&
     !refuse.test(q)&&!q.includes('?')){
    const parts=clauses(q);
    if(parts.length>=2&&ending.test(parts.at(-1).span)&&
        parts.slice(0,-1).every(({span})=>claims(span).length>0)){
      return {...result,checked:'Thanks for letting me know. Take care!',origin:'Conversation repair',
        failure:'The draft missed your goodbye after a fact. No fact was saved by this reply.'};
    }
  }
  return result;
}
export async function finish(t,raw,live){
  return display(t,raw,await checked(t,raw,live));
}
