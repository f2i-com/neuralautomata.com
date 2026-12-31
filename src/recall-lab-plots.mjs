// These commands draw both the gallery SVGs and the live Canvas frames.
const ink='#eef6ff',light='#b3c8ec',sky='#74b8ff',gold='#ffc260',red='#ff8197',mint='#62f3d3',violet='#b69aff',line='#213960',panel='#101f40';
const short=(s,n)=>Array.from(s).length>n?Array.from(s).slice(0,n-1).join('')+'…':s;
const pct=n=>(100*n).toFixed(0)+'%';
export function chart(p,v,id){
  p.rect(0,0,600,344,'#050c24');
  const text=(s,x,y,c=light,size=18,align='left')=>p.text(s,x,y,c,size,align);
  const center=(s,x,y,c,size)=>text(s,x,y,c,size,'center');
  const right=(s,y,c,size)=>text(s,572,y,c,size,'right');
  if(id==='sleep'){
    text(v.name+'’s preference',25,31,ink,20);
    right(v.prior+'  →  '+v.latest,31,mint,20);
    for(const [r,row] of [v.awake,v.sleep].entries()){
      const y=70+r*128;
      text(r?'Sleep':'Awake',25,y+43,r?mint:gold,21);
      text((r?v.tick:0)+' shifts',25,y+69,light,16);
      for(const [i,age] of row.age.entries()){
        const x=138+i*89,c=age==='current'?mint:age==='old'?gold:red;
        if(!r)center(i===0?'First':i===4?'Last':String(i+1),x+38,y-8,light,15);
        p.rect(x,y,77,75,age==='missing'?'#3c1d37':age==='current'?'#103b46':'#392e2c');
        p.rect(x,y+71,77,4,c);
        if(age==='missing'){
          p.line([[x+31,y+13],[x+46,y+28]],4,c);
          p.line([[x+46,y+13],[x+31,y+28]],4,c);
        }else for(let j=0;j<5;j++){
          const h=(age==='old'?[13,20,10,18,8]:[9,13,23,17,12])[j];
          p.rect(x+17+j*9,y+33-h,6,h,c);
        }
        center(age==='missing'?'Lost':age==='old'?'Old':'New',x+38,y+57,c,18);
      }
      text('Guess   '+row.raw,138,y+103,row.outcome==='latest'?mint:gold,18);
      right('Guard   '+row.answer,y+103,ink,18);
    }
    center(v.hit?'Survivors before repair':'Both copies started with one new cell',300,333,light,17);
  }
  if(id==='contradiction'){
    text(short(v.person,11)+'’s preference',24,32,ink,21);right('Time '+v.time,32,light,18);
    for(let i=0;i<2;i++){
      const c=v.candidates[i],x=22+i*287,y=57;
      const active=c?.status==='active',t=active?(i?violet:mint):light;
      p.rect(x,y,268,169,panel);p.rect(x,y,268,4,c?t:line);
      if(!c){center('Free slot',x+134,143,light,19);continue}
      text(short(c.source,7),x+15,96,t,19);
      text('t '+c.time,x+252,96,light,14,'right');
      text(short(c.word,9),x+15,138,ink,23);
      text(c.kind==='correct'?'Direct correction':'Report',x+15,169,light,17);
      text(c.status,x+15,202,active?t:red,18);
      text(pct(c.score),x+248,202,light,17,'right');
    }
    p.line([[156,230],[156,248],[444,248],[444,230]],2,line);
    p.line([[300,248],[300,271]],2,sky);
    p.dot(300,248,6,sky);
    center(short(v.answer,20),300,299,v.status==='disputed'?gold:mint,25);
    center(v.status==='disputed'?'Two sources disagree':'Current decision',300,326,light,17);
  }
  if(id==='forgetting'){
    text(v.a.name+' · '+pct(v.a.strength),48,29,mint,19);
    right(v.b.name+' · '+pct(v.b.strength),29,gold,19);
    const x=t=>61+t*3.94,y=s=>287-s*223;
    for(let i=0;i<=4;i++){
      p.line([[x(0),y(i/4)],[x(128),y(i/4)]],1,line);
      text(i*25+'%',51,y(i/4)+6,light,15,'right');
    }
    const passive=t=>v.mode==='fixed'?1:2**(-t/v.half);
    const points=(n,f)=>Array.from({length:n+1},(_,i)=>[x(i),y(f(i))]);
    p.line(points(128,passive),2,'#5c5261');
    for(let i=0;i<=128;i+=16){
      center(i,x(i),314,light,16);
      p.line([[x(i),64],[x(i),287]],1,line);
    }
    for(let i=0;i<32;i++)p.rect(x(i*4),y(v.threshold),9,2,red);
    p.line(points(v.tick,passive),6,gold);
    p.line(points(v.tick,t=>v.values[t]),3,mint);
    for(const t of v.events)p.dot(x(t),y(v.values[t]),5,mint);
    p.line([[x(v.tick),50],[x(v.tick),287]],2,sky);
    p.dot(x(v.tick),y(v.b.strength),9,gold);p.dot(x(v.tick),y(v.a.strength),6,mint);
    center('Elapsed ticks',300,339,light,15);
  }
  if(id==='association'){
    const coords=[[64,76],[211,76],[369,76],[528,76],[64,243],[211,243],[369,243],[528,243]];
    for(const {a,b,weight} of v.edges){
      const [u,w]=[v.people[a],v.people[b]],on=u.score>0&&w.score>0;
      let path=[coords[a],coords[b]];
      if(b-a>1&&coords[a][1]===coords[b][1]){
        const [from,to]=path;
        const edge=from[1]===76?20:322;
        path=[from,[from[0],edge],[to[0],edge],to];
      }
      p.line(path,Math.min(9,2+2*weight),on?mint:'#354976');
    }
    for(const {id:i,name,status,score} of v.people){
      const [x,y]=coords[i],active=status==='active';
      const c=!active?red:i===v.cue?gold:score?mint:light;
      p.dot(x,y,36,c);p.dot(x,y,33,panel);
      if(score>0)p.dot(x,y,30*Math.sqrt(score),'#254b70');
      center(active?pct(score):'×',x,y+6,c,18);
      center(name,x,y+62,c,19);
    }
    p.rect(190,151,220,41,'#050c24');
    center(v.hops+' '+(v.hops===1?'hop':'hops')+' from '+v.direct.name,300,178,ink,19);
  }
  if(id==='dreaming'){
    for(let j=0;j<4;j++){
      center(v.names[j],204+j*106,26,ink,19);
      center(v.truth[j],204+j*106,52,light,17);
    }
    for(const [i,row] of v.rows.entries()){
      const y=67+i*53;
      text(row.label,15,y+28,i===3?violet:ink,18);
      row.answers.forEach((a,j)=>{
        const lost=a==='Unavailable',ok=a===v.truth[j],x=155+j*106;
        p.rect(x,y,98,44,lost?panel:ok?'#0b3742':'#421f3b');
        center(lost?'Lost':a,x+49,y+28,lost?light:ok?mint:red,18);
      });
    }
  }
}
