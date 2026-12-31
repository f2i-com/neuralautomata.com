// The ZIPP demo and the independent JS reference share only the experiment
// schedule, noise inputs and measurements. Each supplies its own model step.
const steps = 32;

function yieldToHost() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise(resolve => {
    if (typeof setImmediate === 'function') setImmediate(resolve);
    else setTimeout(resolve, 0);
  });
}

function makeRunner(evaluate) {
  const state = { latest: 0, cache: null, pending: Promise.resolve() };
  return function run(options, onProgress) {
    const job = ++state.latest;
    // A ZIPP session can execute only one graph at a time. A superseded run
    // stops at the next step boundary before its successor starts.
    const result = state.pending.then(() => runPair(state, job, evaluate, options, onProgress));
    state.pending = result.catch(() => {});
    return result;
  };
}

async function runPair(state, job, evaluate, options = {}, onProgress = () => {}) {
  const { style = 0, seed = 49196, x = 48, y = 48, full = false } = options;
  const check = () => {
    if (job !== state.latest) throw new DOMException('Superseded by a new texture', 'AbortError');
  };
  check();
  const base = style + '/' + seed;
  const edit = full ? 'full' : x + '/' + y;
  const previous = state.cache?.base === base ? state.cache : null;
  const total = previous ? steps : 2 * steps;
  let completed = 0;
  onProgress(0);
  await yieldToHost();
  check();

  // Recompute the whole tile for each field. Never mask or blend the output.
  async function generate(field) {
    let lastYield = performance.now();
    for (let i = 0; i < steps; i++) {
      field = await evaluate(field, controls(i, steps, style, side));
      check();
      onProgress(++completed / total);
      if (completed < total && performance.now() - lastYield >= 6) {
        await yieldToHost();
        lastYield = performance.now();
      }
      check();
    }
    return field;
  }

  if (previous?.edit === edit) {
    onProgress(1);
    check();
  } else {
    const [original, changed] = start({ seed, x, y, full });
    const before = previous?.before ?? await generate(original);
    check();
    // Keep a finished original even if another edit interrupts the second field.
    state.cache = { base, before };
    const after = await generate(changed);
    check();
    state.cache = { base, edit, before, after };
  }
  // Returning copies lets a canvas consumer modify its arrays safely.
  return { before: state.cache.before.slice(), after: state.cache.after.slice() };
}
