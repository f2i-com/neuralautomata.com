import {board,common,sets,fraction,score,addresses} from './board.mjs';

export const study={
  ...common('adaptive'),title:'Early exit',
  description:'How much work can memory cells skip if they stop as soon as they have an answer?',
  intro:'Copies of each number spread by local votes. Every cell on the left updates every round. On the right a cell stops updating when all eight bits are filled, even if they are wrong.',
  controls:[['writers','Starting copies',[1,2,4,8,16].map(n=>[String(n),n+' per square'])],
    fraction('Wrong copies',[0,10,25,50]),sets],
  metrics:['Keep voting','Stop when full','Updates skipped'],
  example:o=>o.percent==='0'?['Test eight copies with errors',{percent:'25',writers:'8'},6]:['Keep the copies, remove errors',{percent:'0'},6],
  view(m){
    const {L,R}=m;
    const note=!m.tick?'Press Step. Only cells with missing bits work on the right.':
      m.percent?'A complete answer can still be wrong. Stopping early locks those mistakes in place.':
      R.ready===1024?'All cells on the right have stopped. The left keeps spending updates without changing the answers.':
        'A filled cell still shares its answer with neighbours, but skips its own update.';
    return {pixels:board(m),left:'Every cell updates',right:'Stop when full',
      legend:'Mint · correct     Blue · correct and stopped     Pink · wrong',
      values:[[score(L.own),L.work+' updates'],[score(R.own),R.work+' updates'],
        [L.work?Math.round(100*(1-R.work/L.work))+'%':'—',R.ready+' of 1024 stopped']],
      finding:addresses+' '+note};
  }
};
