/* Same evidence for all three questions, including a real city on the shorter path. */
(()=>{
  'use strict';
  function run({middle='helps',question=''}={}){
    if(!['helps','trusts','follows'].includes(middle))throw Error('Invalid relation.');
    const reg={Lance:'P7',Alice:'P2',Orla:'P10',Dana:'P9',Mara:'P0',Rafi:'P4',Edda:'P11',Otis:'P8'};
    const names=Object.fromEntries(Object.entries(reg).map(([k,v])=>[v,k]));
    const route=['trusts',middle,'follows','city'];
    const lanes=[['Lance','Alice','Orla','Rafi'],['Lance','Alice','Dana','Edda'],['Lance','Alice','Mara','Otis']];
    if(!question.trim())question='Where does the person the person the person Lance trusts '+middle+' follows live?';
    const predicted=window.Lab12.decodeQuestion(question,reg);
    const grid=new window.CellGrid(7),claims=[];
    const say=(p,f,v)=>p+' '+({city:'lives in',colour:'likes',job:'works as a'}[f]||f)+' '+v+'.';
    for(const [person,field,value] of [
      ['Lance','trusts','Alice'],['Alice','helps','Orla'],['Alice','trusts','Dana'],['Alice','follows','Mara'],
      ['Orla','follows','Rafi'],['Dana','follows','Edda'],['Mara','follows','Otis'],
      ['Mara','city','Darwin'],['Otis','city','Sydney'],['Edda','city','Hobart'],['Rafi','city','Perth']
    ]){
      grid.write('S0',reg[person],field,reg[value]||value);
      claims.push({source:'Mia',person,field,value,text:say(person,field,value)});
    }
    const read=(program,cell)=>window.Lab12.read(program,cell,reg,grid,claims);
    return {question,claims,lanes,route,...predicted,grid:read(predicted.plan,true),exact:read(predicted.plan,false),
      old:read(predicted.oldPlan,false),shortcut:read({person:'Lance',fields:['trusts','follows','city']},true),
      frames:grid.frames,pulses:grid.pulses,probe:claims.at(-1),ticks:7,model:'1M · contextual roles',checkpoint:window.PHRASING.id};
  }
  window.Middle12={run};
})();
