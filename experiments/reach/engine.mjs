// Each row in a layer stores the candidate input positions for one output.
// Two unsigned 32-bit words cover all 64 inputs without rounding.
export const LENGTH = 64;
export const STEPS = 10;
export const PERIOD = 3;
export const MAX_RADIUS = 6;

export function propagate(radius, prefix) {
  if (!Number.isInteger(radius) || radius < 0 || radius > MAX_RADIUS) {
    throw new RangeError('Radius must be a whole number from zero to six');
  }
  let previous = new Uint32Array(LENGTH*2);
  for (let i = 0; i < LENGTH; i++) previous[2*i+(i>>>5)] = 1 << (i&31);
  const layers = [previous];
  for (let depth = 1; depth <= STEPS; depth++) {
    const current = new Uint32Array(previous.length);
    for (let i = 0; i < LENGTH; i++) {
      for (let j = Math.max(0, i-radius); j <= i; j++) {
        current[2*i] |= previous[2*j];
        current[2*i+1] |= previous[2*j+1];
      }
    }
    // Ordered prefix scan after the local operation, including the cell itself.
    if (prefix && depth % PERIOD === 0) {
      for (let i = 1; i < LENGTH; i++) {
        current[2*i] |= current[2*i-2];
        current[2*i+1] |= current[2*i-1];
      }
    }
    layers.push(current);
    previous = current;
  }
  return layers;
}

export function trace(layers, position) {
  if (!Number.isInteger(position) || position < 1 || position > LENGTH) {
    throw new RangeError('Position must be a whole number from 1 to 64');
  }
  const base = (position-1)*2;
  return layers.map(layer => {
    const inputs = new Uint8Array(LENGTH);
    let count = 0;
    for (let i = 0; i < LENGTH; i++) {
      inputs[i] = (layer[base+(i>>>5)] >>> (i&31)) & 1;
      count += inputs[i];
    }
    return {inputs,count};
  });
}
