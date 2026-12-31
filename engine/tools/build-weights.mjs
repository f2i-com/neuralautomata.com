// Losslessly pack the two supplied F2i checkpoint exports as little-endian
// float32 values. Keep the model metadata and the original checkpoint hashes.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2] || fileURLToPath(new URL(
  '../../../Neural-Automata-Websites-Source/Neural-Automata-Websites/', import.meta.url
));
const write = (file, bytes) => writeFileSync(new URL(file, import.meta.url), bytes);
function verified(file, hash) {
  const bytes = readFileSync(resolve(src, file));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, 'Unexpected bytes in ' + file);
  return bytes;
}
const hashes = {
  memory: '0133ad3963b86e5b22dfa0e4e051073f1725490bfcc6eebf06bf60ff54404cd1',
  language: 'b3b2baf8013a8c2007868ebfa58fce412ef5329495c0f95c0c8453f1a9f93384'
};
const models = {};
for (const [mode, hash] of Object.entries(hashes)) {
  const model = JSON.parse(verified('public/lab/models/' + mode + '.json', hash));
  for (const tensor of Object.values(model.parameters)) {
    const packed = Buffer.alloc(4 * tensor.data.length);
    tensor.data.forEach((value, index) => {
      packed.writeFloatLE(value, 4 * index);
      assert.equal(packed.readFloatLE(4 * index), value);
    });
    tensor.f32le = packed.toString('base64');
    delete tensor.data;
  }
  models[mode] = model;
}
write('../weights.js', '// F2i Neural Automata checkpoints, packed by tools/build-weights.mjs.\n' +
  'globalThis.NAWeights = ' + JSON.stringify(models, null, 2) + ';\n');
write('reference-fixtures.json', verified('tests/reference-fixtures.json',
  '4c23536c18caba80d95f9cc034ed00f051713ad4cd506c755063976613a8e08e'));
