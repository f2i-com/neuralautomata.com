/* Role decoding and phrase assembly. Facts never enter the question interpreter. */
(()=>{
'use strict';
const H=window.SYNTAX13,W={};
for(const [key,s] of Object.entries(H.weights)){
  const raw=atob(s),buf=Uint8Array.from(raw,ch=>ch.charCodeAt(0));
  W[key]=new Float32Array(buf.buffer);
}
const zeros=n=>new Float32Array(n);
function dense(key,x){
  const w=W[key+'.weight'],b=W[key+'.bias'],out=zeros(w.length/x.length);
  for(let j=0;j<out.length;j++){
    let acc=b?b[j]:0;
    for(let i=0;i<x.length;i++)acc+=x[i]*w[j*x.length+i];
    out[j]=acc;
  }
  return out;
}
function assemble(tags){
  const result=[],stack=[],suffix=[];
  function close(){
    let j=0;
    for(const token of stack.reverse()){
      if(token)result.push(token);
      else if(j<suffix.length)result.push(suffix[j++]);
    }
    result.push(...suffix.slice(j));stack.length=suffix.length=0;
  }
  for(const tag of tags){
    if(H.boundaries.includes(tag.word.toLowerCase()))close();
    if(tag.syntaxRole==='open')stack.push(null);
    if(tag.syntaxRole==='prefix')stack.push(tag);
    if(tag.syntaxRole==='link')suffix.push(tag);
  }
  close();
  return result;
}
function roles(question,reg,project=dense,wide=false,mask=null){
  const old=Lab12.decodeQuestion(question,reg);
  const {slots}=old;
  const representations=mask?old.representations.map((r,i)=>
    !slots[i]&&/^\p{Nd}+$/u.test(old.decisions[i].word)?{...r,vec:mask}:r):old.representations;
  const names=Object.fromEntries(Object.entries(reg).map(([name,id])=>[id,name]));
  const start=slots.findIndex(Boolean),pool=zeros(96),zero=zeros(96);
  const z=representations.map(({vec},i)=>{
    const pos=[0,0,0];
    pos[i<start?0:i===start?1:2]=3;
    return project('word',[...vec,...pos]).map((x,j)=>{pool[j]=Math.max(pool[j],x);return Math.max(0,x);});
  });
  const summary=project('summary',pool);
  let best=0,at=-1,goal='';
  const cls=z.map((row,i)=>{
    const context=project('local',[...row,...(z[i-1]||zero),...(z[i+1]||zero),...(z[i-2]||zero),...(z[i+2]||zero)]);
    if(wide){
      const delta=project('wide',[...(z[i-3]||zero),...(z[i+3]||zero),...(z[i-4]||zero),...(z[i+4]||zero)]);
      for(let j=0;j<context.length;j++)context[j]+=delta[j];
    }
    const logits=project('output',row.map((v,j)=>v+Math.max(0,context[j]+summary[j])));
    let k=0;
    for(let j=1;j<8;j++)if(logits[j]>logits[k])k=j;
    for(let j=8;j<logits.length;j++){
      const score=logits[j]-logits[k];
      if(score>best){at=i;goal=H.labels[j];best=score;}
    }
    return k;
  });
  const decisions=old.decisions.map(({word},i)=>{
    let emit='',role='',syntaxRole='';
    if(slots[i]){role='start';emit=names[slots[i]];}
    else if(i===at){role='target';emit=goal;}
    else if(cls[i]>=2){role='link';emit=H.labels[cls[i]].replace('prefix:','');syntaxRole=cls[i]>=5?'prefix':'link';}
    else if(cls[i]===1)syntaxRole='open';
    return {word,emit,role,syntaxRole:syntaxRole||role,step:0};
  });
  return {names,start,slots,at,goal,decisions,old,representations};
}
function decodeQuestion(question,reg){
  const {names,start,slots,at,goal,decisions,old}=roles(question,reg);
  const ordered=assemble(decisions),literal=decisions.filter(t=>t.role==='link');
  const valid=slots.filter(Boolean).length===1&&at>=0&&!slots[at]&&ordered.length<6;
  if(valid)[...ordered,decisions[at]].forEach((t,j)=>t.step=j+1);
  const program=tokens=>valid?{person:names[slots[start]],fields:[...tokens.map(t=>t.emit),goal]}:{person:'',fields:[]};
  let j=0;
  const oldDecisions=old.decisions.map(t=>({...t,step:old.plan.person?(t.role==='target'?old.plan.fields.length:t.role==='link'?++j:0):0}));
  return {plan:program(ordered),literalPlan:program(literal),oldPlan:old.plan,decisions,oldDecisions};
}
function run({depth=6,form='nested',city='Perth',missing=false,disputed=false,reroute=false,question=''}={},decoder=decodeQuestion){
  if(!Number.isInteger(depth)||depth<3||depth>6||!['Perth','Hobart'].includes(city))throw Error('Check depth and city.');
  const lanes=[['Lance','Alice','Orla','Rafi','Edda','Vera'],['Lance','Dana','Mara','Ivo','Nell','Otis']].map(a=>a.slice(0,depth));
  const route=['trusts','helps','follows','trusts','helps'].slice(0,depth-1).concat('city');
  const slots=[7,2,10,4,11,5,9,0,1,3,8];
  const reg=Object.fromEntries([...new Set(lanes.flat())].map((p,i)=>[p,'P'+slots[i]]));
  const grid=new CellGrid(7),claims=[];
  function put(source,person,field,value){
    const text=person+' '+(field==='city'?'lives in':field)+' '+value+'.';
    claims.push({source,person,field,value,text});
    grid.write(source==='Mia'?'S0':'S1',reg[person],field,reg[value]||value);
  }
  const edit=Math.floor((depth-1)/2),active=Number(reroute);
  put('Mia','Lance','trusts',lanes[active][1]);
  put('Mia','Lance','helps','Dana');
  put('Mia','Dana','trusts','Mara');
  for(const b of [0,1]){
    for(let i=1;i<depth-1;i++){
      if(b===active&&missing&&i===edit)continue;
      put('Mia',lanes[b][i],route[i],lanes[b][i+1]);
    }
  }
  if(disputed&&!missing)put('Jin',lanes[active][edit],route[edit],lanes[1-active][edit+1]);
  for(const b of [1-active,active])put('Mia',lanes[b].at(-1),'city',b?'Sydney':city);
  if(!question.trim()){
    const past={trusts:'trusted',helps:'helped',follows:'followed'};
    const first=form==='nested'?'Find the person helped by the person trusted by Lance.':
      'Find the person trusted by Lance. Find the person helped by that person.';
    question=[first,...route.slice(2,-1).map(f=>'Find the person '+past[f]+' by that person.'),'Where does that person live?'].join(' ');
  }
  const d=decoder(question,reg);
  const read=(p,cell)=>Lab12.read(p,cell,reg,grid,claims);
  return {question,claims,lanes,route,reference:{person:'Lance',fields:route},...d,grid:read(d.plan,true),exact:read(d.plan,false),
    literal:read(d.literalPlan,false),old:read(d.oldPlan,false),frames:grid.frames,pulses:grid.pulses,probe:claims.at(-1),
    ticks:7,model:'1M Â· nested reads',checkpoint:H.name};
}
window.Reason13={run,decodeQuestion,roles};
})();
