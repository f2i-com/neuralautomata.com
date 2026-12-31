// Neural Automata texture checkpoint, adapted from zipp-lab/zipp/index.mjs.
// The host owns the ZIPP GPU Lab runtime. A single prepared IR v4 graph runs
// the learned 5 × 5 rule once for every diffusion step.
import { side, checkpoint, makeRunner, measure, radius } from './model.mjs';

const cells = side * side;
const width = 48;

// First gather five columns per site, then five rows of these strips.
// This preserves the original (y, x, dy, dx) order while reducing the largest
// index dimension from 230,400 to 46,080, within ZIPP's default limits.
function neighbourhoods() {
  const horizontal = new Float32Array(cells * 5);
  const vertical = new Float32Array(cells * 5);
  let j = 0;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      for (let d = -2; d <= 2; d++) {
        horizontal[j] = y * side + (x + d + side) % side;
        vertical[j] = ((y + d + side) % side) * side + x;
        j++;
      }
    }
  }
  return { horizontal, vertical };
}

export async function texture(runtime) {
  const nodes = [];
  function op(name, fields) {
    const id = nodes.length;
    nodes.push({ id, op: name, ...fields });
    return id;
  }
  const input = (shape, data) => op('input', data === undefined ? { shape } : { shape, data });
  const reshape = (a, shape) => op('reshape', { a, shape });
  const select = (a, offsets) => op('index_select', {
    a, b: input([offsets.length], offsets), axis: 0
  });
  const matmul = (a, b) => op('matmul', { a, b });
  const add = (a, b) => op('add', { a, b });

  const field = input([cells]);
  const features = input([1, 7]);
  const signal = input([1]);
  const clean = input([1]);
  const { horizontal, vertical } = neighbourhoods();
  const strips = reshape(select(field, horizontal), [cells, 5]);
  const patches = reshape(select(strips, vertical), [cells, 25]);

  // The 25 samples vary by cell. The three style and four time inputs are
  // the same across the tile, so their projection can be broadcast.
  const weights = (i, j) => checkpoint.subarray(i * width, j * width);
  const spatial = input([25, width], weights(0, 25));
  const temporal = input([7, width], weights(25, 32));
  const bias = input([width], weights(32, 33));
  const readout = input([width, 1], weights(33, 34));
  const offset = input([1], checkpoint.subarray(34 * width));
  const condition = add(matmul(features, temporal), bias);
  const hidden = op('relu', { a: add(matmul(patches, spatial), condition) });
  const raw = add(reshape(matmul(hidden, readout), [cells]), offset);
  const lower = op('maximum', { a: raw, b: input([1], [-1]) });
  const predicted = op('minimum', { a: lower, b: input([1], [1]) });
  const output = add(op('mul', { a: field, b: signal }), op('mul', { a: predicted, b: clean }));
  const session = await runtime.prepare({
    version: 4, nodes, outputs: [{ id: output, name: 'field' }]
  });
  const run = makeRunner(async (source, ctrl) => {
    const { outputs } = await session.run({ inputs: {
      [field]: source, [features]: ctrl.subarray(1, 8),
      [signal]: ctrl.subarray(8, 9), [clean]: ctrl.subarray(9, 10)
    } });
    return outputs.field.data;
  });
  return { run, measure, radius, dispose: () => session.dispose() };
}
