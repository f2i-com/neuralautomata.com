/* The question model chooses time and fields. Replay uses structured reports. */
(()=>{
'use strict';
const sources=['Mia','Jin','Uma','Nell'];  // matches Lab12.read
const address=c=>[c.source,c.person,c.field].join('/');
const report=c=>c.person+' '+({city:'lives in',job:'works as a',colour:'likes'}[c.field]||c.field)+' '+c.value+'.';

function story({depth=6,city='Perth',missing=false,disputed=false,reroute=false}={}){
  if(!Number.isInteger(depth)||depth<3||depth>6||!['Perth','Hobart'].includes(city))
    throw Error('Check depth and city.');
  const lanes=[['Lance','Alice','Orla','Rafi','Edda','Vera'],['Lance','Dana','Mara','Ivo','Nell','Otis']].map(a=>a.slice(0,depth));
  const route=['trusts','helps','follows','trusts','helps'].slice(0,depth-1).concat('city');
  const slots=[7,2,10,4,11,5,9,0,1,3,8];
  const reg=Object.fromEntries([...new Set(lanes.flat())].map((p,i)=>[p,'P'+slots[i]]));
  const events=[];
  function put(year,person,field,value,source='Mia'){
    const c={year,source,person,field,value};
    events.push({...c,text:report(c)});
  }
  put(2004,'Lance','trusts','Alice');
  put(2004,'Lance','helps','Dana');
  put(2004,'Dana','trusts','Mara');
  const edit=Math.floor((depth-1)/2);
  // Apply interventions to both routes so asking a different question never
  // changes the evidence supplied to either reader.
  for(const [b,lane] of lanes.entries()){
    for(let i=1;i<depth-1;i++){
      if(missing&&i===edit)continue;
      put(2004,lane[i],route[i],lane[i+1]);
      if(disputed&&!missing&&i===edit)put(2004,lane[i],route[i],lanes[1-b][i+1],'Jin');
    }
    put(2004,lane.at(-1),'city',b?'Hobart':'Darwin');
  }
  put(2012,lanes[0].at(-1),'city',city);
  put(2017,'Lance','trusts','Dana');
  put(2022,lanes[1].at(-1),'city','Sydney');
  if(reroute)put(2024,'Lance','trusts','Alice');
  return {reg,events,route,lanes};
}

function replay(events,reg,year=null){
  if(year!==null&&!Number.isInteger(year))throw Error('Expected an integer year or null for latest.');
  // Sort a copy. Within the same year, the last report in input order wins
  // only for its own source, person and field. Other sources keep their votes.
  const rows=events.map((row,id)=>{
    if(!Number.isInteger(row.year)||!sources.includes(row.source))throw Error('Check report year and source.');
    return {...row,id};
  }).sort((a,b)=>a.year-b.year||a.id-b.id);
  const grid=new CellGrid(7),writes=[],active=new Map(),latest=new Map();
  for(const c of rows){
    const key=address(c);
    latest.set(key,c);
    if(year!==null&&c.year>year){c.state='future';continue;}
    const previous=active.get(key);
    if(previous)previous.state='superseded';
    c.state='active';
    active.set(key,c);
    // Replay all eligible writes, including those that will be superseded.
    // CellGrid creates fresh frame arrays for every pulse.
    grid.write('S'+sources.indexOf(c.source),reg[c.person],c.field,reg[c.value]||c.value);
    writes.push({id:c.id,previousValue:previous?.value??null,frames:grid.frames,pulses:grid.pulses});
  }
  return {grid,writes,events:rows,claims:rows.filter(c=>c.state==='active'),
    latestClaims:rows.filter(c=>latest.get(address(c))===c).map(({state,...c})=>c)};
}

function run(options={}){
  const {reg,lanes,route,events}=story(options);
  const past={trusts:'trusted',helps:'helped',follows:'followed'};
  const question=options.question?.trim()||[
    'For ticket 2019, as of 2012, find the person helped by the person trusted by Lance.',
    ...route.slice(2,-1).map(f=>'Find the person '+past[f]+' by that person.'),
    'Which city does that person live in?'
  ].join(' ');
  const d=Reason17.decodeQuestion(question,reg);
  const {role,gate,time}=window.HEADS17;
  const memory=replay(events,reg,d.year);
  const {grid,claims,latestClaims,writes}=memory;
  function read(plan,cell=false,old=false){
    const year=old?null:d.year;
    const rows=old?latestClaims:claims;
    const result=Lab12.read(plan,cell,reg,grid,rows);
    return {...result,year};
  }
  const decline=year=>({answer:'Unsupported',trace:[],reply:'The reader declined this question.',year});
  return {question,reg,lanes,route,...d,events:memory.events,claims,latestClaims,writes,
    grid:d.rejected?decline(d.year):read(d.plan,true),
    exact:d.rejected?decline(d.year):read(d.plan),
    old:d.oldRejected?decline(null):read(d.oldPlan,false,true),
    literal:read(d.literalPlan),frames:grid.frames,pulses:grid.pulses,
    probe:memory.events.find(c=>c.id===writes.at(-1)?.id)??null,
    ticks:grid.ticks,model:'Language NCA 1.7',checkpoint:[role,gate,time].join(' + ')};
}
Object.assign(window.Reason17,{run,replay,story});
})();
