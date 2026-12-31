import weights from './weights.json' with {type:'json'};
import {grid, breadthFirst, exact, perceive, evolve, SIZE, WIDTH, HEIGHT, LIMIT} from './grid.mjs';
export {WIDTH, HEIGHT, LIMIT};

// The portable implementation evaluates this fixed learned function once for
// each possible neighbourhood. The eight inputs are individual firing signs.
// Neither the target, shortest path nor exact wave enters the neural rollout.
export function portableTable() {
  const table = new Uint8Array(256);
  for (let bits = 0; bits < 256; bits++) {
    let logit = weights['2.bias'][0];
    for (let j = 0; j < 8; j++) {
      let a = weights['0.bias'][j];
      for (let k = 0; k < 8; k++) a += ((bits >> k) & 1) * weights['0.weight'][8*j+k];
      logit += Math.max(0,a)*weights['2.weight'][j];
    }
    table[bits] = +(logit > 0);
  }
  return table;
}

// The ZIPP graph expands each current mask into eight binary inputs and
// applies the trained excitation head to every site in a single batch.
export async function predictor(runtime) {
  const nodes = [];
  function op(op,attrs) {
    const id = nodes.length;
    nodes.push({id,op,...attrs});
    return id;
  }
  const param = (shape,key) => op('input',{shape,data:weights[key]});
  const bits = new Float32Array(256*8);
  for (let j = 0; j < bits.length; j++) bits[j] = ((j >> 3) >> (j & 7)) & 1;
  const lookup = op('input',{shape:[256,8],data:bits});
  const mask = op('input',{shape:[SIZE]});
  const signs = op('index_select',{a:lookup,b:mask,axis:0});
  function linear(a,n,key) {
    const b = param([n,8],key+'.weight');
    const product = op('matmul',{a,b,transposed:true});
    return op('add',{a:product,b:param([n],key+'.bias')});
  }
  const hidden = op('relu',{a:linear(signs,8,'0')});
  const logit = linear(hidden,1,'2');
  const id = op('gt',{a:logit,b:op('input',{shape:[1],data:[0]})});
  const session = await runtime.prepare({version:4,nodes,outputs:[{id,name:'trigger'}]});
  return {
    async run(values) {
      const {outputs} = await session.run({inputs:{[mask]:values}});
      return outputs.trigger.data;
    },
    dispose:()=>session.dispose()
  };
}

export function measure(wave, prediction, open) {
  let reachable=0, hit=0, mistakes=0, error=0, falsePositive=0;
  for (const i of open) {
    const observed = wave[i] >= 0, predicted = prediction[i] >= 0;
    if (observed) reachable++;
    if (observed !== predicted) {
      mistakes++;
      if (predicted) falsePositive++;
    } else if (observed) {
      hit++;
      error += Math.abs(wave[i]-prediction[i]);
    }
  }
  return {accuracy:1-mistakes/open.length, mae:hit ? error/hit : 0,
          reachable, hit, open:open.length, falsePositive, error};
}

export async function maze(runtime = null) {
  const net = runtime ? await predictor(runtime) : null;
  const lookup = net ? null : portableTable();
  const mask = new Float32Array(SIZE), firing = new Uint8Array(SIZE);
  const exactMask = new Uint8Array(SIZE);
  let open, predictedCells, distance, revision=0;
  const api = {
    tick:0,
    reset(options={}) {
      revision++;
      const board = grid(options);
      const search = breadthFirst(board);
      distance = search.distance;
      open = board.open;
      api.walls = board.walls;
      api.source = board.source;
      api.goal = board.goal;
      api.path = search.path;
      api.cells = board.cells;
      predictedCells = board.cells.slice();
      api.bfs = new Int16Array(SIZE).fill(-1);
      for (const i of open) if (board.cells[i]) api.bfs[i] = 0;
      api.neural = api.bfs.slice();
      api.wave = api.bfs.slice();
      api.tick = 0;
      // Reset scratch data at newly walled sites as well.
      firing.fill(0);
      mask.fill(0);
      exactMask.fill(0);
    },
    async step() {
      if (api.tick >= LIMIT) return;
      const token = revision;
      perceive(predictedCells,open,mask,firing);
      const triggers = net ? await net.run(mask) : null;
      if (token !== revision) return;
      const tick = ++api.tick;
      perceive(api.cells,open,exactMask,firing);
      evolve(api.cells,open,exactMask,exact,api.wave,tick);
      for (const i of open) {
        if (distance[i] === tick) api.bfs[i] = tick;
        const s = predictedCells[i];
        predictedCells[i] = s === 16 ? 0 : s ? s+1 : triggers ? triggers[i] : lookup[mask[i]];
        if (predictedCells[i] === 1 && api.neural[i] < 0) api.neural[i] = tick;
      }
    },
    metrics:()=>measure(api.wave,api.neural,open),
    dispose() {
      revision++;
      if (net) net.dispose();
    }
  };
  api.reset();
  return api;
}
