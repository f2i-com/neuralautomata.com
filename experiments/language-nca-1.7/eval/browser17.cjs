/* Consume text and dated reports only. Expected plans and answers stay in Python. */
global.window=global;
for(const f of ['weights','expanded','cells','browser','syntax','reason','learned','policy','heads15','reader15','heads16','reader16','heads17','reader17','history'])require('../viewer/'+f+'.js');
const people=['Mia','Jin','Uma','Nell'];
const input=JSON.parse(require('fs').readFileSync(0,'utf8'));
const out=input.map(({reg,logs,q})=>{
  const d=Reason17.decodeQuestion(q,reg);
  const program=p=>p.person?[reg[p.person],p.fields]:null;
  const names=Object.fromEntries(Object.entries(reg).map(([a,b])=>[b,a]));
  const traces=logs.map(events=>{
    const rows=events.map(([year,op,s,p,field,v])=>{
      if(op!=='WRITE')throw Error('Expected a dated write.');
      return {year,source:people[Number(s.slice(1))],person:names[p],field,value:names[v]||v};
    });
    const m=Reason17.replay(rows,reg,d.year);
    const read=cell=>Lab12.read(d.plan,cell,reg,m.grid,m.claims).trace.map(t=>({
      person:reg[t.person],field:t.field,value:reg[t.value]||t.value,sources:t.sources.map(s=>'S'+people.indexOf(s)).sort()
    }));
    const grid=read(true);
    if(JSON.stringify(grid)!==JSON.stringify(read(false)))throw Error('Store disagreement.');
    return grid;
  });
  return {current:program(d.plan),previous:program(d.oldPlan),year:d.year,support:d.support,
    rejected:d.rejected,order:d.order,numbers:d.numbers,traces};
});
process.stdout.write(JSON.stringify(out));
