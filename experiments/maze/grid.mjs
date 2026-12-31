// The outside rim is solid. Moore neighbours may cross a diagonal corner,
// exactly as in Pulse Garden. Both breadth-first search and waves use this graph.
export const WIDTH = 81, HEIGHT = 51, LIMIT = 180, SIZE = WIDTH * HEIGHT;
const W = WIDTH;
const offsets = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];

export function grid({gap = 1, direction = 'left', layout = 1} = {}) {
  const walls = new Uint8Array(SIZE).fill(1);
  const rect = (x1, y1, x2, y2, bit = 0) => {
    for (let y = y1; y <= y2; y++) {
      walls.fill(bit, y * W + x1, y * W + x2 + 1);
    }
  };
  // World 1 is the demonstration maze. Other worlds vary the turns,
  // widths, baffles and two small side rooms without moving the endpoints.
  let random = (layout * 873547 + 13) >>> 0;
  function pick(bound) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return Math.floor(random * bound / 4294967296);
  }
  for (const bottom of [false, true]) {
    const r = 2 + pick(2);
    const edge = 5 + pick(3), inner = 14 + pick(2);
    const a = 17 + pick(5), b = 29 + pick(4), c = 48 + pick(4), d = 59 + pick(5);
    const y = n => bottom ? HEIGHT - 1 - n : n;
    const route = [[7,25], [7,edge], [a,edge], [a,inner], [b,inner], [b,edge],
                   [c,edge], [c,inner], [d,inner], [d,edge], [73,edge], [73,25]];
    for (let i = 1; i < route.length; i++) {
      const [x0, t0] = route[i - 1], [x1, t1] = route[i];
      rect(x0-r, Math.min(y(t0), y(t1))-r, x1+r, Math.max(y(t0), y(t1))+r);
    }
    // A side room has a one-cell neck. Some layouts also let a wide
    // corridor brush its edge and give the wave a second way in.
    const room = 38 + pick(5);
    const start = Math.max(edge + r + 3, 12);
    rect(room, Math.min(y(edge), y(start)), room, Math.max(y(edge), y(start)));
    rect(room-4, Math.min(y(start), y(17)), room+4, Math.max(y(start), y(17)));
  }
  rect(2,20,78,30);
  for (const [base, top] of [[14,true], [28,false], [50,true], [64,false]]) {
    const x = base + pick(3), height = 4 + pick(4);
    rect(x, top ? 20 : 31-height, x+2, top ? 19+height : 30, 1);
  }
  rect(39,20,41,30,1);
  const lo = 25 - Math.floor(gap/2);
  if (gap) rect(39,lo,41,lo+gap-1);
  const left = 25*W+6, right = 25*W+74;
  const source = direction === 'left' ? left : right;
  const goal = direction === 'left' ? right : left;
  const cells = new Uint8Array(SIZE), open = [];
  for (let i = 0; i < SIZE; i++) if (!walls[i]) open.push(i);
  for (const offset of [0,...offsets]) cells[source+offset] = 1;
  return {walls, source, goal, cells, open};
}

export function breadthFirst({walls, source, goal, cells}) {
  const distance = new Int16Array(SIZE).fill(-1);
  const prev = new Int16Array(SIZE).fill(-1);
  const queue = new Int16Array(SIZE);
  let start = 0, end = 0;
  const order = [1,-1,-W,W,-W-1,-W+1,W-1,W+1];
  for (const d of [0,...order]) {
    if (!cells[source+d]) continue;
    queue[end++] = source+d;
    distance[source+d] = 0;
  }
  while (start < end) {
    const i = queue[start++];
    for (const d of order) {
      const j = i+d;
      if (walls[j] || distance[j] >= 0) continue;
      queue[end++] = j;
      distance[j] = distance[i]+1;
      prev[j] = i;
    }
  }
  const path = [];
  if (distance[goal] >= 0) for (let i = goal; i >= 0; i = prev[i]) path.push(i);
  return {distance,path:path.reverse()};
}

// One bit per adjacent firing cell, from north-west to south-east, skipping self.
// The same perception is evaluated independently on each model's current state.
export function perceive(cells, open, mask, firing) {
  for (const i of open) firing[i] = +(cells[i] === 1 || cells[i] === 2);
  for (const i of open) {
    mask[i] = firing[i-W-1] | firing[i-W]<<1 | firing[i-W+1]<<2 |
              firing[i-1]<<3 | firing[i+1]<<4 |
              firing[i+W-1]<<5 | firing[i+W]<<6 | firing[i+W+1]<<7;
  }
}

export const exact = Uint8Array.from({length:256}, (_,bits) => {
  let count = 0;
  for (let k = 0; k < 8; k++) count += (bits >> k) & 1;
  return +(count >= 2);
});

// Perception captured all previous firing bits before any cell updates in place.
export function evolve(cells, open, mask, rule, arrival, tick) {
  for (const i of open) {
    const state = cells[i];
    cells[i] = state === 16 ? 0 : state ? state+1 : rule[mask[i]];
    if (arrival && cells[i] === 1 && arrival[i] < 0) arrival[i] = tick;
  }
}
