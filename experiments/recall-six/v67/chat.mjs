import {prepare as read} from '../v66/chat.mjs';
import {shortenPath} from './evidence.mjs';
export {workspace,generate,sentence,TURN_LIMIT,finish,acknowledgeFact} from '../v66/chat.mjs';

export async function prepare(input,mode,opt={}){
  const turn=await read(input,mode,opt);
  if(opt.compressionOff||!turn.overflow)return turn;
  return shortenPath(turn,opt.historyOff?[]:input.history||[]);
}
