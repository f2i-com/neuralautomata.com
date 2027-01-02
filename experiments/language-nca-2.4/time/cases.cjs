'use strict';
// Each sentence has its own annotation. Gold turn references are explicit
// sentence numbers, independent of the sort and interval implementations.
const people='Ava Ben Clara David Emma Finn Gina Hugo Iris Jack Kate Leon Mia Noah Olive Paul Rosa Sam Tom Vera Will Zoe Nora Owen'.split(' ');
const cities='Rome Paris London Lisbon Berlin Sydney Tokyo Madrid Oslo Prague Vienna Dublin'.split(' ');
const move=(p,v,y,i=0)=>({
  text:[p+' moved to '+v+' in '+y, 'In '+y+', '+p+' moved to '+v,
    p+' relocated to '+v+' in '+y, 'During '+y+', '+p+' moved to '+v,
    p+' moved to '+v+' during '+y, 'In '+y+', '+p+' relocated to '+v][i%6]+'.',
  subject:p,value:v,year:y,kind:'move'
});
const live=(p,v)=>({text:p+' lives in '+v+'.',subject:p,value:v,kind:'live',year:null});
const plan=(p,v,y)=>({text:p+' planned to move to '+v+' in '+y+'.',subject:p,value:v,year:y,kind:'plan'});
const relative=(v,day)=>({text:'Lena moved to '+v+' '+day+'.',subject:'Lena',value:v,kind:'move',year:null,day});
const q=(tag,subject,year,ref)=>({tag,subject,year,ref});
function story(group,variant,rows,qs) {
  const facts=rows.map((row,i)=>({...row,sentence:i+1}));
  const turns=qs.map(({tag,subject,year,ref})=>{
    const question=year?'Where did '+subject+' live in '+year+'?':'Where does '+subject+' live now?';
    const gold=typeof ref==='number'
      ?{action:'ANSWER',values:[facts[ref-1].value],sentences:[ref]}
      :{action:ref,values:[],sentences:[]};
    return {tag,subject,year,question,gold};
  });
  return {group,variant,text:facts.map(f=>f.text).join(' '),facts,turns};
}
function cases() {
  const out=[];
  for(let i=0;i<24;i++) {
    const group='T'+String(i+1).padStart(2,'0'), p=people[i], z=people[(i+11)%24];
    const a=cities[(5*i)%12], b=cities[(5*i+3)%12], c=cities[(5*i+8)%12];
    const early=1995+i, late=early+5;
    const first=move(p,a,early,i), second=move(p,b,late,i+1), extra=live(z,c);
    function add(v,x,y,middle,now) {
      out.push(story(group,v,[x,y,extra],[
        q('between',p,early+2,middle),q('transition',p,late,v==='plan'?1:'CLARIFY'),
        q('now',p,null,now),q('unrelated',z,null,3)
      ]));
    }
    add('base',first,second,1,2);
    add('reverse',second,first,2,1);
    add('swap',move(p,a,late,i),move(p,b,early,i+1),2,1);
    add('plan',first,plan(p,b,late),1,1);
  }

  // Additional cases are reported separately from the 24 paired families.
  const row=move('Lena','Rome',2010), later=move('Lena','Paris',2015);
  const other=live('Otto','Berlin');
  const probe=(name,rows,answers)=>out.push(story(name,'probe',[...rows,other],[
    ...answers.map(([tag,y,ref])=>q(tag,'Lena',y,ref)),q('unrelated','Otto',null,rows.length+1)]));
  probe('boundary',[row,later],[['beforeFirst',2009,'UNKNOWN'],['beforeMove',2014,1],['moveYear',2015,'CLARIFY']]);
  probe('conflicting',[row,later,move('Lena','Lisbon',2015)],
    [['beforeMove',2014,1],['afterConflict',2016,'CLARIFY'],['now',null,'CLARIFY']]);
  probe('correction',[row,later,{...move('Lena','Lisbon',2015),text:'Correction: Lena moved to Lisbon in 2015.'}],
    [['beforeMove',2014,1],['afterCorrection',2016,3],['now',null,3]]);
  probe('visit',[row,{text:'Lena visited Paris in 2015.',subject:'Lena',value:'Paris',year:2015,kind:'visit'}],
    [['visitYear',2015,1],['afterVisit',2016,1],['now',null,1]]);
  probe('relative',[relative('Rome','yesterday'),relative('Paris','today')],
    [['noAnchor',2010,'UNKNOWN'],['noAnchor',2020,'UNKNOWN'],['now',null,2]]);
  probe('relativeReverse',[relative('Paris','today'),relative('Rome','yesterday')],
    [['noAnchor',2010,'UNKNOWN'],['noAnchor',2020,'UNKNOWN'],['now',null,1]]);
  probe('currentConflict',[live('Lena','Paris'),live('Lena','Rome')],
    [['noAnchor',2010,'UNKNOWN'],['noAnchor',2020,'UNKNOWN'],['now',null,'CLARIFY']]);
  probe('currentCorrection',[live('Lena','Paris'),{...live('Lena','Rome'),text:'Actually, Lena lives in Rome.'}],
    [['noAnchor',2010,'UNKNOWN'],['noAnchor',2020,'UNKNOWN'],['now',null,2]]);
  return out;
}
module.exports=cases;
if(require.main===module) for(const d of cases()) console.log(JSON.stringify(d));
