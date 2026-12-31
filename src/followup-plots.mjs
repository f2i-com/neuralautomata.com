// The gallery and both live editions use these same views of the simulation.
const BG='#050c24', GRID='#1a2c51', INK='#ecf5ff', LIGHT='#a8bce1';
const MINT='#66f6d7', LILAC='#bc9bff', GOLD='#ffc060', RED='#ff6f85';
const pct=n=>(100*n).toFixed(1)+'%';
export const WIDTH=600, HEIGHT=344;

export function painter(canvas){
  canvas.width=2*WIDTH;
  canvas.height=2*HEIGHT;
  const g=canvas.getContext('2d');
  g.scale(2,2);
  return {
    rect(x,y,w,h,c){
      g.fillStyle=c;g.fillRect(x,y,w,h);
    },
    dot(x,y,r,c){
      g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();
    },
    line(points,w,c){
      g.lineWidth=w;g.strokeStyle=c;g.lineJoin='round';g.lineCap='round';
      g.beginPath();g.moveTo(points[0][0],points[0][1]);
      for(let i=1;i<points.length;i++)g.lineTo(points[i][0],points[i][1]);
      g.stroke();
    },
    text(label,x,y,c=LIGHT,size=15,align='left'){
      g.fillStyle=c;g.font='bold '+size+'px Geist, Arial, sans-serif';g.textAlign=align;
      g.fillText(String(label),x,y);
    }
  };
}

const spectrum=['#192d50','#273c7d','#4145aa','#574adc','#4973fe','#2b9dfa','#0bbfd9','#20d4bf','#54f3cf','#abffdf'];
export function tracePlot(p,m){
  p.rect(0,0,WIDTH,HEIGHT,BG);
  const x0=51, cell=8.25, changed=63-m.distance, marker=x0+(changed+.5)*cell;
  const title='Cue '+(changed+1)+'   ·   '+ 'ABCD'[m.a.cue]+' → '+'ABCD'[m.b.cue];
  p.text(title,20,23,INK,17);
  p.text('Change by position',580,23,LIGHT,15,'right');
  const tints=['#a58ffc','#41c6f3','#ffae81','#87f8c8'];
  for(let row=0;row<2;row++){
    const input=row?m.b.input:m.a.input;
    p.text(row?'II':'I',34,42+14*row,row?LILAC:MINT,13,'right');
    for(let j=0;j<64;j++)p.rect(x0+j*cell,33+14*row,6.6,9,tints[input[j]]);
  }
  p.line([[marker-4.8,31],[marker-4.8,58],[marker+4.8,58],[marker+4.8,31],[marker-4.8,31]],2,INK);
  for(let r=0;r<=10;r++){
    const y=74+r*13.5, entry=m.history[r];
    if(r===0||r===3||r===6||r===9||r===10)p.text(r,34,y+10,r===m.tick?INK:LIGHT,13,'right');
    for(let j=0;j<64;j++){
      const tv=entry?entry.effects[j]:0;
      const tone=entry?spectrum[tv===0?0:Math.min(9,1+Math.floor(9*Math.sqrt(tv))) ]:'#101c38';
      p.rect(x0+j*cell,y,6.8,11,tone);
    }
    if(r===m.tick)p.dot(588,y+5,3.4,MINT);
  }
  p.text('Step',15,239,LIGHT,13);
  p.text('Output 64',578,239,INK,14,'right');
  p.text('Predicted probabilities',20,267,INK,16);
  p.text('I',408,267,MINT,16,'right');
  p.text('First',417,267,LIGHT,14);
  p.text('II',500,267,LILAC,16,'right');
  p.text('Second',509,267,LIGHT,14);
  for(let i=0;i<4;i++){
    const x=21+i*144;
    p.text('ABCD'[i],x,309,INK,18);
    for(let k=0;k<2;k++){
      const v=(k?m.b:m.a).probs[i];
      p.rect(x+23,286+17*k,101,11,GRID);
      if(v>0)p.rect(x+23,286+17*k,Math.max(1,v*101),11,k?LILAC:MINT);
    }
  }
}

export function trafficPlot(p,m,opts){
  p.rect(0,0,WIDTH,HEIGHT,BG);
  const colours=[MINT,LILAC], routes=[opts.a,opts.b];
  const positions=m.positions.map(([x,y])=>[48+x*21,32+y*20]);
  for(let y=0;y<=14;y++)for(let x=0;x<=24;x++)p.dot(48+x*21,32+y*20,1,'#15243f');
  for(let side=0;side<2;side++)for(const route of ['direct','outer']){
    const path=m.paths[side][route].map(i=>positions[i]);
    p.line(path,8,'#19284a');
  }
  for(let side=0;side<2;side++)for(const name of ['direct','outer']){
    if(routes[side]!==name&&routes[side]!=='both')continue;
    const ids=m.paths[side][name];
    const path=ids.map(i=>positions[i]);
    p.line(path,4,side?'#60448f':'#126571');
    for(let j=1;j<ids.length;j++){
      if((m.trail[ids[j]]&m.trail[ids[j-1]]&(1<<side))!==0)p.line([path[j-1],path[j]],3,colours[side]);
    }
  }
  for(let i=0;i<positions.length;i++){
    const [x,y]=positions[i];
    const v=m.trail[i], active=m.state[i];
    const ink=v===3?INK:v===1?MINT:v===2?LILAC:'#475980';
    if(active)p.dot(x,y,13,active===1?'#166569':'#50357b');
    p.dot(x,y,5.6,m.cooldown[i]?GOLD:ink);
    p.dot(x,y,3.5,active?INK:BG);
    if(m.loss[i]){
      p.dot(x,y,10,'#682342');
      p.line([[x-4,y-4],[x+4,y+4]],3,RED);
      p.line([[x-4,y+4],[x+4,y-4]],3,RED);
    }
  }
  for(let side=0;side<2;side++){
    const path=m.paths[side].direct;
    for(const i of [path[0],path[path.length-1]]){
      const [x,y]=positions[i];
      p.dot(x,y,11,colours[side]);p.dot(x,y,7,BG);
      if(m.state[i]||m.trail[i])p.dot(x,y,4,colours[side]);
    }
    const y=positions[path[0]][1];
    p.text(side?'B':'A',21,y+6,colours[side],19,'center');
    p.text(side?'B':'A',579,y+6,colours[side],19,'center');
  }
  p.text('Shared route',300,154,LIGHT,16,'center');
  p.text('A  ·  '+(opts.a==='both'?'both routes':opts.a),302,88,MINT,16,'center');
  p.text('B  ·  '+(opts.b==='both'?'both routes':opts.b),302,266,LILAC,16,'center');
}

function memoryGrid(p,answers,cues,x,y,tint){
  // One dot per byte, in the same order in both banks. Merge runs so the
  // portable canvas doesn't need a separate command for each matching byte.
  p.rect(x,y,256,64,tint);
  for(let row=0;row<16;row++){
    let start=-1;
    for(let col=0;col<=64;col++){
      const j=row*64+col;
      if(col<64&&answers[j]!==cues[j]){
        if(start===-1)start=col;
      }else if(start!==-1){
        p.rect(x+start*4,y+row*4,(col-start)*4,4,'#222f51');
        start=-1;
      }
    }
  }
  for(let i=1;i<64;i++)p.rect(x+i*4-1,y,1,64,BG);
  for(let j=1;j<16;j++)p.rect(x,y+j*4-1,256,1,BG);
}
export function clockPlot(p,m,o){
  p.rect(0,0,WIDTH,HEIGHT,BG);
  const X=t=>61+508*t/128, Y=rate=>37+134*(1-rate);
  p.text('Exact recall',19,21,INK,16);
  p.text(o.match==='time'?'Elapsed ticks':'Transfers',570,21,LIGHT,14,'right');
  for(const n of [100,75,50,25,0]){
    const y=Y(n/100);
    p.text(n+'%',49,y+5,LIGHT,13,'right');
    p.rect(61,y,508,1,GRID);
  }
  for(const t of [0,32,64,96,128]){
    const x=X(t);
    p.rect(x,37,1,134,GRID);p.text(t,x,193,LIGHT,13,'center');
  }
  const x=X(m.tick);
  p.rect(x,37,1,134,'#63799c');
  for(let i=0;i<2;i++){
    const arm=i?m.slow:m.fast, ink=i?LILAC:MINT;
    const pts=arm.history.map((v,t)=>[X(t),Y(v)]);
    if(pts.length>1)p.line(pts,i?3:5,ink);
    p.dot(x,Y(arm.rate),i?4:7,ink);
    const left=i?320:25;
    p.text(i?'Slow  ·  1 in '+o.period:'Fast  ·  every tick',left,236,ink,16);
    p.text(pct(arm.rate),left+256,236,INK,16,'right');
    memoryGrid(p,arm.answers,m.cues,left,249,ink);
  }
}
