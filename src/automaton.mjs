import {prepareLattice} from "./lattice.mjs";
/* An illustrative, deterministic three-dimensional cellular automaton.
   The lattice and drawing are independent of the learned research models. */
(() => {
  const canvas = document.querySelector('#lattice');
  const ctx = canvas.getContext('2d');
  const label = document.querySelector('#generation');
  const playback = document.querySelector('#playback');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const N = 27, W = N+8, W2 = W*W, mid = (W-1)/2;
  const index = (x,y,z) => x*W2+y*W+z;
  const neighbours = [];
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++)
    if(a||b||c)neighbours.push(index(a,b,c));
  const core = new Float32Array(W**3), life = new Float32Array(W**3);
  let seed=23, state=seed, gen=0, cloud=[], yaw=-0.73, tilt=0.46;
  let running = !reduced.matches, visible=true, drag=null, renderTask=null;
  function random(){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  }
  function initialize(){
    state=seed;
    life.fill(0);
    const a=random()*6,b=random()*6,c=random()*6;
    for(let x=4;x<W-4;x++)for(let y=4;y<W-4;y++)for(let z=4;z<W-4;z++){
      const u=(x-mid)*.366+a, v=(y-mid)*.366+b, w=(z-mid)*.366+c;
      const g=Math.sin(u)*Math.cos(v)+Math.sin(v)*Math.cos(w)+Math.sin(w)*Math.cos(u);
      const h=Math.cos(x*.73+z*.48)+Math.sin(y*.54-x*.36+1.2);
      const value=g+.27*h+(random()-.5)*1.1;
      core[index(x,y,z)]=+(g+.27*h>.72); life[index(x,y,z)]=+(value>.18);
    }
    cloud=[];
    for(let k=0;k<215;k++){
      const point=Array.from({length:3},()=> (random()-.5)*(N+6));
      point[k%3]=(N*.5+random()**2*5)*(random()>.5?1:-1);
      cloud.push({point,s:.17+random()**2*.72,t:random()*6.28});
    }
    gen=0;
    draw();
  }
  const ready=prepareLattice(N,W,neighbours);
  let updating=false;
  async function advance(){
    if(updating)return;
    updating=true;
    try {
      const step=await ready;
      await step(life,core);
      gen++;
      draw();
    }catch(error){
      play(false);
      label.textContent='Unavailable';
      console.error(error);
    }finally{updating=false}
  }
  function draw(){
    const width=canvas.clientWidth, height=canvas.clientHeight;
    if(!width||!height)return;
    const scale=Math.min(2,Math.max(1.5,window.devicePixelRatio||1));
    if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)){
      canvas.width=Math.round(width*scale);
      canvas.height=Math.round(height*scale);
    }
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,width,height);
    const cost=Math.cos(tilt),sint=Math.sin(tilt),cos=Math.cos(yaw),sin=Math.sin(yaw);
    const d=Math.min(height/((1.48*sint+cost)*N+7),width/(1.58*N+7));
    const axes=[[cos,-sin*sint,-sin*cost],[0,-cost,sint],[sin,cos*sint,cos*cost]];
    const order=axes.map(a=>Math.sign(a[2])||1);
    const pitch=axes.map((a,i)=>[a[0]*order[i],a[1]*order[i]]);
    const jumps=[W2*order[0],W*order[1],order[2]];
    const cells=[];
    const put=(x,y,z,size,i,t=0)=>{
      let q=cos*z-sin*x;
      cells.push({x:width/2+d*(cos*x+sin*z),y:height/2-d*(cost*y-sint*q),z:sint*y+cost*q,size,i,t});
    };
    for(let x=4;x<W-4;x++)for(let y=4;y<W-4;y++)for(let z=4;z<W-4;z++){
      const i=index(x,y,z);
      if(!life[i]||(life[i+jumps[0]]&&life[i+jumps[1]]&&life[i+jumps[2]])) continue;
      put(x-mid,y-mid,z-mid,.965,i);
    }
    for(const {point:p,s,t} of cloud)put(p[0],p[1]+Math.cos(t+gen*.04)*.6,p[2],s,0,t);
    cells.sort((a,b)=>a.z-b.z);
    // Orient the three camera-facing quads once, then shade by local occlusion.
    const faces=pitch.map((_,j)=>{
      const a=pitch[(j+1)%3],b=pitch[(j+2)%3],f=pitch[j];
      return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[(f[0]+a[0]*u+b[0]*v)*.5,(f[1]+a[1]*u+b[1]*v)*.5]);
    });
    const palette = [[3,12,89],[3,22,151],[8,36,211],[15,58,246],[37,91,255],[74,132,255],[131,176,255],[185,212,255],[216,235,255]];
    const lut=Array.from({length:256},(_,i)=>{
      const t=i/256*8,k=t|0;
      return 'rgb('+palette[k].map((v,j)=>Math.round(v+(palette[k+1][j]-v)*(t-k))).join(',')+')';
    });
    for(const {x,y,z,size,i,t} of cells){
      const m=d*size;
      const tint=i? ((Math.imul(i,1517492417)>>>0)/4294967296-.5)*.17:(Math.sin(t)+.45)*.19;
      for(let j=0;j<3;j++){
        const k=i+jumps[j];
        if(i&&life[k])continue;
        const o=i?life[k+W2]+life[k-W2]+life[k+W]+life[k-W]+life[k+1]+life[k-1]-1:0;
        const f=faces[j];
        let light=(j===1?.76:pitch[j][0]>0?.24:.48)+tint+.004*z-o*.105;
        if(i && j!==1){ for(let t=1;t<Math.min(W-(Math.floor(i/W)%W),8);t++) if(life[k+W*t]) {light-=.19-.017*t;break;} }
        ctx.fillStyle=lut[Math.max(0,Math.min(255,light*255|0))];
        ctx.beginPath();
        ctx.moveTo(x+m*f[0][0],y+m*f[0][1]);
        for(let v=1;v<4;v++)ctx.lineTo(x+m*f[v][0],y+m*f[v][1]);
        ctx.closePath();ctx.fill();
      }
    }
    label.textContent=String(gen).padStart(4,'0');
  }
  function scheduleDraw(){
    if(!renderTask)renderTask=requestAnimationFrame(()=>{renderTask=null;draw()});
  }
  function play(on){
    running=on;
    playback.setAttribute('aria-label',on?'Pause simulation':'Play simulation');
    playback.title=playback.getAttribute('aria-label');
    canvas.parentElement.classList.toggle('paused',!on);
  }
  playback.onclick=()=>play(!running);
  document.querySelector('#step').onclick=()=>{play(false);advance()};
  document.querySelector('#restart').onclick=()=>{yaw=-.73;tilt=.46;initialize()};
  document.querySelector('#shuffle').onclick=()=>{seed+=79;initialize()};
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX,e.clientY,yaw,tilt];
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;
    yaw=drag[2]+(e.clientX-drag[0])*.009;
    tilt=Math.max(.07,Math.min(1.45,drag[3]+(e.clientY-drag[1])*.007));
    scheduleDraw();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null});
  canvas.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();
    yaw+=(e.key==='ArrowLeft'?-.15:e.key==='ArrowRight'?.15:0);
    tilt=Math.max(.07,Math.min(1.45,tilt+(e.key==='ArrowUp'?-.12:e.key==='ArrowDown'?.12:0)));
    scheduleDraw();
  };
  new ResizeObserver(scheduleDraw).observe(canvas);
  new IntersectionObserver(([e])=>{visible=e.isIntersecting}).observe(canvas);
  reduced.addEventListener('change',()=>play(!reduced.matches));
  play(running);
  initialize();
  setInterval(()=>{if(running&&visible&&!document.hidden&&!drag)advance()},850);
})();
