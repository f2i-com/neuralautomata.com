// Freeze a matched number of survivors by location or by random selection.
export const radii = [15, 16, 22, 28, 36, 46];
export const seeds = [1, 7, 13, 29, 43];
export const size = 65, centre = 32, cut = 15, release = 30, end = 60;
export const names = ['baseline', 'outside', 'random'];
const cells = size * size;
const distance2 = i => (i%size-centre)**2 + (Math.floor(i/size)-centre)**2;
export const survivors = [];
for (let i = 0; i < cells; i++) if (distance2(i) > cut*cut) survivors.push(i);

export function grid() {
  const lab = {size, tick:0, holding:true, count:0};
  for (const name of names) {
    const arm = {
      mask:new Uint8Array(cells), drift:new Uint8Array(cells),
      pixels:new Uint8ClampedArray(cells*4)
    };
    arm.frame = () => arm.pixels.slice();
    lab[name] = arm;
  }
  return lab;
}

export function resetMasks(lab, radius, seed) {
  if (!Number.isInteger(radius) || radius < cut || radius > 46) throw new RangeError('Radius must be 15–46.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Expected a 32-bit seed.');
  for (const name of names) {
    lab[name].mask.fill(0);
    lab[name].first95 = null;
  }
  lab.radius = radius;
  lab.seed = seed;
  lab.tick = 0;
  lab.holding = true;
  lab.count = 0;
  for (const i of survivors) if (distance2(i)>radius*radius) {
    lab.outside.mask[i] = 1;
    lab.count++;
  }
  // The spatial permutation is independent of the Bloom update generator.
  // Reuse its prefix across radii for a given seed.
  const order = survivors.slice();
  let s = (seed ^ 0x85ebca6b) || 1;
  for (let k = 0; k < lab.count; k++) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    const j = k + Math.floor((s >>> 0) / 4294967296 * (order.length - k));
    const site = order[j];
    order[j] = order[k];
    lab.random.mask[site] = 1;
  }
}

export function update(arm, tick, pixels, overlap, rgb, change, changed) {
  arm.pixels = pixels;
  arm.overlap = overlap;
  arm.rgb = rgb;
  arm.change = change;
  arm.changed = changed;
  if (arm.first95 === null && overlap >= .95) arm.first95 = tick;
}
