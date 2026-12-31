import {board,common,sets,fraction,score,addresses} from './board.mjs';

export const study={
  ...common('transplant'),title:'Memory graft',
  description:'Can a few cells from a second memory change the answers in the first?',
  intro:'Two grids store different numbers at the same addresses. Copy whole squares on the left and the same number of scattered cells on the right. Each bit takes a local majority vote.',
  controls:[fraction('Donated cells',[25,0,12.5,37.5,50,62.5,75,87.5,100]),sets],
  metrics:['Donor · groups','Donor · scattered','Cells copied'],
  example:o=>o.percent==='75'?['Donate one quarter',{percent:'25'},6]:['Donate three quarters',{percent:'75'},6],
  view(m){
    const {L,R}=m;
    const reason=m.tick===0?'These are the answers right after copying. Press Step to let each cell vote.':
      L.donor>R.donor?'Scattered donations are easier for the original memory to outvote here.':
      L.donor<R.donor?'Scattered donor cells have won over more addresses than the intact squares.':
      'The two layouts give the same number of donor answers at this step.';
    return {pixels:board(m),left:'Whole squares',right:'Scattered cells',
      legend:'Gold · donor     Mint · original     Line · donor answers',
      values:[[score(L.donor),L.own+' original'],[score(R.donor),R.own+' original'],[m.count,'On each grid']],
      finding:addresses+' '+reason};
  }
};
