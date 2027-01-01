/* A test of direction on an unchanged set of reports. */
(()=>{
  'use strict';
  function run({question='',plural=false}={}){
    const reg={Lance:'P7',Alice:'P2',Dana:'P9',Orla:'P10',Mara:'P0'};
    const claims=[],grid=new window.CellGrid(7);
    const lanes=[['Lance','Alice','Dana'],['Alice','Mara']];
    function store(source,person,field,value){
      const text=person+' '+(field==='city'?'lives in':field)+' '+value+'.';
      claims.push({source,person,field,value,text});
      grid.write(source==='Mia'?'S0':'S1',reg[person],field,reg[value]||value);
    }
    store('Mia','Lance','trusts','Alice');
    store('Mia','Alice','trusts','Dana');
    store('Mia','Alice','follows','Mara');
    if(plural){
      store('Jin','Orla','trusts','Alice');
      lanes.push(['Orla','Alice']);
    }
    store('Mia','Mara','city','Darwin');
    if(!question.trim())question='Who trusts Alice?';
    const predicted=window.Lab12.decodeQuestion(question,reg);
    const read=(program,cell)=>window.Lab12.read(program,cell,reg,grid,claims);
    return {question,claims,lanes,route:['trusts'],...predicted,grid:read(predicted.plan,true),
      exact:read(predicted.plan,false),old:read(predicted.oldPlan,false),frames:grid.frames,pulses:grid.pulses,
      probe:claims.at(-1),ticks:7,model:'1M · contextual roles',checkpoint:window.PHRASING.id};
  }
  window.Direction12={run};
})();
