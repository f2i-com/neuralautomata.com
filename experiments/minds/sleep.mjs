import {board,common,sets,fraction,score,addresses} from './board.mjs';

export const study={
  ...common('sleep'),title:'Quiet repair',
  description:'Does letting a noisy memory run by itself help it keep more answers?',
  intro:'Flip one bit in each damaged cell. The left grid waits. On the right, each cell votes with its neighbours on every bit without seeing the original number again.',
  controls:[fraction('Cells damaged',[75,10,25,50,90,100]),
    ['fault','Bit flipped',[['mixed','Random in each cell'],['same','Same bit throughout']]],sets],
  metrics:['Idle recall','After voting','Answers gained'],
  example:o=>o.fault==='mixed'?['Flip the same bit at each fault',{fault:'same'},6]:['Vary the bit from cell to cell',{fault:'mixed'},6],
  view(m){
    const {L,R}=m,diff=R.own-L.own;
    const note=m.tick===0?'Both sides have the same damage. Press Step to start voting.':
      diff<0?'Voting made recall worse. Neighbours that share a wrong bit can spread it.':
      diff>0?'Voting recovered more answers overall. A wrong bit can be outvoted when neighbours still have the right one.':
      'Both sides have the same score. Change which bit flips to test whether errors reinforce each other.';
    return {pixels:board(m),left:'Idle memory',right:'Local voting',
      legend:'Mint · correct     Pink · wrong     Line · correct answers',
      values:[[score(L.own),m.count+' initial flips'],[score(R.own),m.tick+' voting rounds'],[(diff>0?'+':'')+diff,'Compared with idle']],
      finding:addresses+' '+note};
  }
};
