import {prepare as previous,finish as check} from '../v69/review.mjs';
import {contextualize,preserveDetail} from './context.mjs';
export {workspace,generate,sentence,TURN_LIMIT,acknowledgeFact} from '../v69/review.mjs';
export async function prepare(input,mode,opt={}){
  const start=performance.now();
  const t=await previous(input,mode,opt);
  const next=contextualize(t,input,opt);
  return {...next,ms:performance.now()-start};
}
export async function finish(t,raw,live){
  return preserveDetail(t,raw,await check(t,raw,live));
}
