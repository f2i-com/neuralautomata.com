import {fields} from './guest-fields.mjs';

const $=id=>document.getElementById(id);
const put=(id,text)=>{$(id).textContent=text};
const wrap=v=>(v+96)%96;

// Guest engines can lack atob. Each tile is encoded as a base frame plus
// runs of changed pixels. Display rounding never enters the measurements.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function unpack(s){
  const end=s.length-(s.endsWith('==')?2:s.endsWith('=')?1:0);
  const out=new Uint8Array(Math.floor(end*6/8));
  let bits=0,value=0,index=0;
  for(let i=0;i<end;i++){
    value=(value<<6)|alphabet.indexOf(s[i]);
    bits+=6;
    if(bits>=8){
      bits-=8;
      out[index++]=(value>>>bits)&255;
    }
  }
  return out;
}
function replay(base,changes){
  const before=unpack(base),after=before.slice(),difference=new Uint8Array(96*96);
  const runs=unpack(changes);
  for(let i=0;i<runs.length;){
    let start=runs[i++]+256*runs[i++];
    const end=start+runs[i++];
    for(;start<end;start++){
      after[start]=runs[i++];
      difference[start]=runs[i++];
    }
  }
  return [before,after,difference];
}

// Submit one small raster per tile to the guest canvas bridge.
function paint(canvas,values,tile,x,y,margin){
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(96,96);
  const data=image.data;
  for(let i=0;i<values.length;i++){
    const t=values[i]/255;
    data[4*i]=Math.round(241-218*t);
    data[4*i+1]=Math.round(246-173*t);
    data[4*i+2]=Math.round(255-27*t);
    data[4*i+3]=255;
  }
  ctx.putImageData(image,0,0);
  if(tile===1)return;
  const r=8+(tile===2?margin:0);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
    const left=x-r+a*96,top=y-r+b*96;
    if(left>=96||top>=96||left+2*r<=0||top+2*r<=0)continue;
    ctx.lineWidth=2;ctx.strokeStyle='white';
    ctx.strokeRect(left,top,2*r,2*r);
    ctx.lineWidth=1;ctx.strokeStyle=tile===0?'#da3b18':'#172451';
    ctx.strokeRect(left,top,2*r,2*r);
  }
}

export function mount(){
  const tiles=[0,1,2].map(i=>$('tile'+i));
  for(const tile of tiles){
    tile.width=96;tile.height=96;
  }
  let last,frames;
  function draw(){
    const x=Number($('patch-x').value),y=Number($('patch-y').value);
    const seed=$('noise').value,full=$('full').checked,margin=Number($('margin').value);
    const key=$('style').value+'/'+seed,record=fields[key],index=(4*y+x)/24;
    const [edit,localScores,fullScores]=record.patches[index];
    const [fraction,peak]=(full?fullScores:localScores)[margin/4];
    const frameKey=key+'/'+(full?'full':index);
    if(frameKey!==last){
      frames=replay(record.before,full?record.full:edit);
      last=frameKey;
    }
    tiles.forEach((canvas,i)=>paint(canvas,frames[i],i,x,y,margin));
    put('fraction',fraction===null?'No change':(fraction*100).toFixed(5)+'%');
    put('peak',peak.toFixed(5));
    const pct=fraction*100,portion=pct>99.95?'Over 99.9%':pct<.05?'Under 0.1%':pct.toFixed(1)+'%';
    const area=(100*((16+2*margin)/96)**2).toFixed(1);
    put('texture-result',fraction===null?'The two pictures match exactly.':
      portion+' of the change falls inside the dark outline, which covers '+area+'% of the picture. '+
      (full?'The whole starting pattern changed. Turn off Replace all noise to edit one patch.':
        peak===0?'Every cell outside stayed the same.':
        'The biggest change outside was '+(peak<.001?'under 0.001':peak.toFixed(3))+' out of a possible 2.'));
    put('brush','Patch centre ('+x+', '+y+')  ·  '+(full?'Full redraw':'Local edit')+'  ·  Seed '+seed);
  }
  function update(){
    $('lab-error').hidden=true;
    try{
      draw();
      put('tstatus','Replay · 32 steps');
    }catch(error){
      $('lab-error').hidden=false;
      put('lab-error','Could not load this recording. '+error.message);
      put('tstatus','Stopped');
    }
  }
  function move(x,y){
    $('patch-x').value=String(wrap(24*Math.round(x/24)));
    $('patch-y').value=String(wrap(24*Math.round(y/24)));
    return update();
  }
  function preset(corner){
    $('style').value=corner?'2':'0';
    $('noise').value=corner?'49226':'49196';
    $('margin').value='8';
    $('full').checked=false;
    return corner?move(0,0):move(48,48);
  }
  for(const id of ['style','full','noise','margin','patch-x','patch-y'])$(id).onchange=update;
  $('corner').onclick=()=>preset(true);
  $('texture-reset').onclick=()=>preset(false);
  tiles[0].onclick=e=>{
    let b;
    try{b=tiles[0].getBoundingClientRect?.()}catch{}
    if(!(b?.width>0&&b.height>0)||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY)){
      put('tstatus','Use the patch coordinates to move the edit.');
      return;
    }
    const x=(e.clientX-b.left)*96/b.width,y=(e.clientY-b.top)*96/b.height;
    if(x>=0&&x<=96&&y>=0&&y<=96)return move(x,y);
    put('tstatus','Use the patch coordinates to move the edit.');
  };
  tiles[0].onkeydown=e=>{
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault?.();
    return move(Number($('patch-x').value)+(e.key==='ArrowRight'?24:e.key==='ArrowLeft'?-24:0),
      Number($('patch-y').value)+(e.key==='ArrowDown'?24:e.key==='ArrowUp'?-24:0));
  };
  return preset(false);
}
