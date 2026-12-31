import {makeGraph} from './graph.mjs';

export const WIDTH=25, HEIGHT=15, LIMIT=44;
export const ROUTES=['direct','outer','both'];
export const positions=[];

// Each relay has a single integer address even when two paths share it.
// Corners specify adjacent horizontal, vertical and diagonal hops.
function connect(corners, mirrored) {
  let [x,y]=corners[0];
  const ids=[];
  function visit() {
    const row=mirrored ? HEIGHT-1-y : y;
    let id=positions.findIndex(p=>p[0]===x && p[1]===row);
    if (id<0) {
      id=positions.length;
      positions.push([x,row]);
    }
    ids.push(id);
  }
  visit();
  for (const [tx,ty] of corners) {
    while (x!==tx || y!==ty) {
      x+=Math.sign(tx-x);
      y+=Math.sign(ty-y);
      visit();
    }
  }
  return ids;
}
export const paths=[false,true].map(mirror=>({
  direct:connect([[0,4],[3,4],[6,7],[18,7],[21,4],[24,4]],mirror),
  outer:connect([[0,4],[3,4],[3,2],[5,0],[8,0],[9,1],[9,3],[10,4],
                 [14,4],[15,3],[15,1],[16,0],[19,0],[21,2],[21,4],[24,4]],mirror)
}));
const size=positions.length;
const inputs=paths.map(path=>path.direct[0]);
const outputs=paths.map(path=>path.direct[path.direct.length-1]);

// Two incoming slots suffice for the branch rejoining each motor. Address
// size is an external launch bit. Address size+1 is permanently silent.
function connections(side,route) {
  const from=new Float32Array(2*size).fill(size+1);
  from[2*inputs[side]]=size;
  for (const key of ['direct','outer']) if (route===key || route==='both') {
    const path=paths[side][key];
    for (let j=1;j<path.length;j++) {
      const offset=2*path[j], prev=path[j-1];
      if (from[offset]===size+1) from[offset]=prev;
      else if (from[offset]!==prev) from[offset+1]=prev;
    }
  }
  return from;
}
const wiring=[0,1].map(side=>ROUTES.map(route=>connections(side,route)));

function portable({a,b,fromA,fromB,cooldown,recovery}) {
  const nextA=new Float32Array(size), nextB=new Float32Array(size);
  const nextCooldown=new Float32Array(size), loss=new Uint8Array(size);
  for (let i=0;i<size;i++) {
    const x=a[fromA[2*i]]||a[fromA[2*i+1]];
    const y=b[fromB[2*i]]||b[fromB[2*i+1]];
    if (x+y===1 && cooldown[i]===0) {
      nextA[i]=x;
      nextB[i]=y;
      nextCooldown[i]=recovery;
    } else {
      loss[i]=x+2*y;
      nextCooldown[i]=Math.max(0,cooldown[i]-1);
    }
  }
  return {nextA,nextB,nextCooldown,loss};
}

function makeTrial(net) {
  const a=new Float32Array(size+2), b=new Float32Array(size+2);
  const cooldown=new Float32Array(size);
  const state=new Uint8Array(size), trail=new Uint8Array(size), loss=new Uint8Array(size);
  const arrival=[-1,-1], status=['waiting','waiting'];
  let fromA, fromB, revision=0;
  const m={
    width:WIDTH,height:HEIGHT,limit:LIMIT,positions,paths,routes:ROUTES,comparison,
    cooldown,state,trail,loss,arrival,status,
    reset(options={}) {
      const {a:routeA='direct',b:routeB='direct'}=options;
      const delay=Number(options.delay ?? 0), recovery=Number(options.recovery ?? 3);
      if (!ROUTES.includes(routeA)||!ROUTES.includes(routeB)) throw Error('Unknown route');
      if (!Number.isInteger(delay)||delay<0||delay>12) throw RangeError('Delay must be 0–12');
      if (!Number.isInteger(recovery)||recovery<0||recovery>8) throw RangeError('Recovery must be 0–8');
      revision++;
      fromA=wiring[0][ROUTES.indexOf(routeA)];
      fromB=wiring[1][ROUTES.indexOf(routeB)];
      m.a=routeA;
      m.b=routeB;
      m.delay=delay;
      m.recovery=recovery;
      m.tick=m.delivered=m.failed=m.rate=m.collisions=m.rejections=0;
      m.done=false;
      arrival.fill(-1);
      a.fill(0);
      b.fill(0);
      state.fill(0);
      trail.fill(0);
      cooldown.fill(0);
      loss.fill(0);
      a[inputs[0]]=1;
      if (delay===0) b[inputs[1]]=1;
      for (let side=0;side<2;side++) {
        status[side]=side===0||delay===0?'moving':'waiting';
        if(status[side]==='waiting')continue;
        const id=inputs[side];
        state[id]=trail[id]=side+1;
        cooldown[id]=recovery;
      }
      m.fires=delay===0 ? 2 : 1;
    },
    async step() {
      if (m.done) return;
      if (!net) return quickStep();
      const token=revision, before=m.tick;
      const next=await net.run(read());
      if(token===revision && before===m.tick) commit(next);
    },
    dispose() {
      revision++;
      if(net) net.dispose();
    }
  };
  function read() {
    b[size]=+(m.tick+1===m.delay);
    return {a,b,fromA,fromB,cooldown,recovery:m.recovery};
  }
  function commit(next) {
    m.tick++;
    a.set(next.nextA);
    b.set(next.nextB);
    cooldown.set(next.nextCooldown);
    let active=0;
    for (let i=0;i<size;i++) {
      const signal=a[i]+2*b[i], dropped=next.loss[i];
      state[i]=signal;
      if (signal) {
        m.fires++;
        trail[i]|=signal;
        if (i===outputs[signal-1]) {
          if (arrival[signal-1]===-1) arrival[signal-1]=m.tick;
        } else active|=signal;
      }
      if (dropped) {
        loss[i]|=dropped;
        if (dropped===3) m.collisions++;
        else m.rejections++;
      }
    }
    m.failed=0;
    m.delivered=0;
    for (let side=0;side<2;side++) {
      if (arrival[side]>=0) {
        status[side]='arrived';
        m.delivered++;
      } else if (side===1 && m.tick<m.delay) status[side]='waiting';
      else if (active&(side+1)) status[side]='moving';
      else {
        status[side]='lost';
        m.failed++;
      }
    }
    m.rate=m.delivered/LIMIT;
    m.done=active===0 && m.tick>=m.delay;
  }
  function quickStep() {
    commit(portable(read()));
  }
  m.reset();
  return {m,quickStep};
}

export async function traffic(runtime=null) {
  const net=runtime ? await makeGraph(runtime,size) : null;
  return makeTrial(net).m;
}

// Use the portable twin to compare all policies synchronously, including
// the extra work from redundant copies after a first success.
export function comparison({delay=0,recovery=3}={}) {
  const {m,quickStep}=makeTrial(null);
  const rows=[];
  for (const a of ROUTES) for (const b of ROUTES) {
    m.reset({a,b,delay,recovery});
    while(!m.done) quickStep();
    rows.push({a,b,delay:m.delay,recovery:m.recovery,arrival:m.arrival.slice(),
      delivered:m.delivered,failed:m.failed,rate:m.rate,fires:m.fires,
      collisions:m.collisions,rejections:m.rejections,tick:m.tick});
  }
  return rows;
}
