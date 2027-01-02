/* Language NCA 1.1. Isolated address planes and synchronous gated transport. */
(()=>{
  'use strict';
  const params = {"initial":[1.02,0.015,1,0.1],"learned":[2.2770988941192627,-0.4085061252117157,2.7183244228363037,-0.0002870708703994751]};
  const person=Array.from({length:12},(_,j)=>'P'+j), sources=['S0','S1','S2','S3'];
  const groups={trusts:person,helps:person,follows:person,city:['Perth','Hobart','Sydney','Darwin'],
                colour:['red','blue','green','gold'],job:['doctor','artist','teacher','pilot']};
  function key(s,p,f){
    if(!sources.includes(s)||!person.includes(p)||!Object.hasOwn(groups,f))throw Error('Invalid grid address.');
    return [s,p,f].join('/');
  }
  function peak(x,i){
    let z=0;
    for(let j=0;j<13;j++)z=Math.max(z,x[13*i+j]);
    return z;
  }
  function amplitudes(x){return Array.from({length:16},(_,i)=>peak(x,i));}
  class CellGrid {
    constructor(ticks=7,rule='learned'){
      if(!Number.isInteger(ticks)||ticks<1||ticks>128||!['learned','fixed','untrained'].includes(rule))
        throw Error('Unsupported tick count or rule.');
      this.ticks=ticks;this.rule=rule;this.planes=new Map();
      this.frames=[];this.pulses=[];this.blocked=[];this.updates=0;
    }
    copy(){
      const g=new CellGrid(this.ticks,this.rule);
      for(const [k,x] of this.planes)g.planes.set(k,x.slice());
      g.frames=this.frames.map(x=>x.slice());g.pulses=this.pulses.map(x=>x.slice());
      g.blocked=this.blocked.slice();g.updates=this.updates;
      return g;
    }
    get nbytes(){return this.planes.size*16*13*4;}
    _apply(address,channel,gain){
      if(!(gain>=0&&gain<=1)||this.blocked.some(i=>!Number.isInteger(i)||i<0||i>15))throw Error('Invalid signal or mask.');
      const fixed=this.rule==='fixed', [a,b,c,d]=params[this.rule==='untrained'?'initial':'learned'];
      const live=this.planes.get(address)||new Float32Array(208);
      this.planes.set(address,live);
      let prior=new Float32Array(208);
      this.frames=[];this.pulses=[];
      for(let t=0;t<this.ticks;t++){
        const next=new Float32Array(208);
        for(let i=0;i<16;i++){
          const start=13*i;
          if(this.blocked.includes(i)){live.fill(0,start,start+13);continue;}
          for(let j=0;j<13;j++){
            const k=start+j;
            const u=t?Math.max(i>=4?prior[k-52]:0,i%4?prior[k-13]:0):(i===0&&j===channel?gain:0);
            next[k]=fixed?(u>.5?u:0):Math.tanh(Math.max(0,Math.fround(a*u)-Math.abs(b)));
          }
          const p=peak(next,i);
          const g=fixed?Number(p>.5):Math.fround(Math.tanh(Math.max(0,Math.fround(c*p)-Math.abs(d))));
          for(let k=start;k<start+13;k++)live[k]+=g*(next[k]-live[k]);
        }
        this.frames.push(amplitudes(live));this.pulses.push(amplitudes(next));
        prior=next;
      }
      this.updates+=this.ticks*16;
    }
    write(s,p,f,v,gain=1){
      const addr=key(s,p,f),j=groups[f].indexOf(v);
      if(j<0)throw Error('Value outside field vocabulary.');
      this._apply(addr,j+1,gain);
    }
    retract(s,p,f,gain=1){this._apply(key(s,p,f),0,gain);}
    _read(p,f,source=null){
      const vals=new Set(), seen=[];
      for(const s of (source===null?sources:[source])){
        const x=this.planes.get(key(s,p,f));
        if(!x)continue;
        const tail=x.subarray(195),z=Math.max(...tail),j=tail.indexOf(z);
        if(j>0&&z>.5){vals.add(groups[f][j-1]);seen.push(s);}
      }
      return {person:p,field:f,value:vals.size>1?'Conflict':([...vals][0]||'Unknown'),sources:seen};
    }
    read(p,f,s=null){return this._read(p,f,s).value;}
    trace(p,fs,s=null){
      if(fs.length<1||fs.length>6||fs.slice(0,-1).some(f=>groups[f]!==person))throw Error('Invalid bounded path.');
      const path=[];
      for(const f of fs){
        const row=this._read(p,f,s);
        path.push(row);
        if(['Unknown','Conflict'].includes(row.value))break;
        p=row.value;
      }
      return path;
    }
  }
  window.CellGrid=CellGrid;
})();
