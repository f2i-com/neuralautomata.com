// Replay the lossless RGB deltas and compact survivor masks. Guest JavaScript
// may lack atob, so only use normal strings and typed arrays.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function unpack(encoded) {
  const length = encoded.length;
  const end = length - (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0);
  const bytes = new Uint8Array(Math.floor(end*6/8));
  let n=0, v=0, bits=0;
  for (let i=0; i<end; i++) {
    v = (v << 6) | alphabet.indexOf(encoded[i]);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[n++] = (v >>> bits) & 255;
    }
  }
  return bytes;
}

export function decode(arm, sample, first) {
  const pixels = arm.pixels;
  const bytes = unpack(sample[3]);
  for (let i=0, k=0; i<bytes.length;) {
    if (!first) k = 4 * (bytes[i++] + 256*bytes[i++]);
    pixels[k++] = bytes[i++];
    pixels[k++] = bytes[i++];
    pixels[k++] = bytes[i++];
    pixels[k++] = 255;
  }
  const changed = unpack(sample[4]);
  const relative = sample[5]&2;
  if (!relative) arm.drift.fill(0);
  for (let i=0; i<changed.length; i+=2) arm.drift[changed[i]+256*changed[i+1]] ^= 1;
  return relative ? sample[6] : changed.length/2;
}
