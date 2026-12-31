import {board,common,sets,fraction,score,addresses} from './board.mjs';

export const study={
  ...common('distributed'),title:'Missing cells',
  description:'How many answers can a memory recover after losing most of its cells?',
  intro:'Each square stores one number. The left starts with one copy and the right with sixteen. Erase the same cells on both grids, then let surviving copies spread into empty spaces.',
  controls:[fraction('Cells erased',[70,10,20,30,40,50,60,80,90]),
    ['shape','Erase pattern',[['scatter','Scattered cells'],['zones','Square by square']]],sets],
  metrics:['One copy','Sixteen copies','Cells erased'],
  example:o=>o.shape==='scatter'?['Erase whole squares first',{shape:'zones'},6]:['Scatter the same losses',{shape:'scatter'},6],
  view(m){
    const {L,R}=m;
    const note=m.tick<4?'Press Step to see a surviving number travel one cell farther.':
      m.shape==='zones'?'Losing a whole square removes all its backups at once.':
        'Even one surviving cell can fill its square. Try grouping the same losses together.';
    return {pixels:board(m),left:'One copy per square',right:'Sixteen copies',
      legend:'Mint · correct     Dark · empty     Line · correct answers',
      values:[[score(L.own),L.blank+' still blank'],[score(R.own),R.blank+' still blank'],[m.count,'Same sites on both']],
      finding:addresses+' '+note};
  }
};
