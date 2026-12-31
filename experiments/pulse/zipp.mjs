import { WIDTH, HEIGHT } from './shared.mjs';

const size = WIDTH * HEIGHT;

// The final input slot stays at zero. Every off-board lookup points there,
// including all three lookups for the slot itself. Edges never wrap.
function neighbours(horizontal) {
  const offsets = new Float32Array(3 * (size + 1)).fill(size);
  const stride = horizontal ? 1 : WIDTH;
  const extent = horizontal ? WIDTH : HEIGHT;
  for (let i = 0; i < size; i++) {
    const position = horizontal ? i % WIDTH : Math.floor(i / WIDTH);
    if (position > 0) offsets[3 * i] = i - stride;
    offsets[3 * i + 1] = i;
    if (position + 1 < extent) offsets[3 * i + 2] = i + stride;
  }
  return offsets;
}

// The host owns the runtime and injects sources before each synchronous tick.
// The graph owns the excitation test, neighbour counts and every transition.
export async function pulse(runtime) {
  const nodes = [];
  const op = (name, fields) => {
    const id = nodes.length;
    nodes.push({ id, op: name, ...fields });
    return id;
  };
  const scalar = value => op('input', { shape: [1], data: [value] });
  const binary = (name, a, b) => op(name, { a, b });
  const choose = (c, a, b) => op('where', { c, a, b });
  const tripleSum = (a, offsets) => {
    const b = op('input', { shape: [offsets.length], data: offsets });
    const strip = op('index_select', { a, b, axis: 0 });
    const triples = op('reshape', { a: strip, shape: [size + 1, 3] });
    return op('sum', { a: triples, axis: 1 });
  };

  const state = op('input', { shape: [size + 1] });
  const barrier = op('input', { shape: [size + 1] });
  const zero = scalar(0), one = scalar(1), two = scalar(2);
  const firing = binary('add', binary('eq', state, one), binary('eq', state, two));
  // Two sums over three cells form a 3 × 3 sum. Remove the centre itself.
  const rows = tripleSum(firing, neighbours(true));
  const count = binary('sub', tripleSum(rows, neighbours(false)), firing);
  const excited = binary('ge', count, two);
  const aged = choose(binary('eq', state, scalar(16)), zero, binary('add', state, one));
  const updated = choose(barrier, zero, choose(state, aged, excited));
  const id = op('slice', { a: updated, begin: [0], shape: [size], stride: [1] });
  const session = await runtime.prepare({ version: 4, nodes, outputs: [{ name: 'cells', id }] });
  const values = new Float32Array(size + 1);
  const mask = new Float32Array(size + 1);
  return {
    async step(cells, walls, next) {
      if (cells.length !== size || walls.length !== size || next.length !== size) {
        throw new RangeError('Pulse Garden expects a ' + WIDTH + ' × ' + HEIGHT + ' board');
      }
      values.set(cells);
      mask.set(walls);
      const { outputs } = await session.run({ inputs: { [state]: values, [barrier]: mask } });
      next.set(outputs.cells.data);
      return next;
    },
    dispose: () => session.dispose()
  };
}
