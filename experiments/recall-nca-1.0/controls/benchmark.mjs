import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {cpus} from 'node:os';
import {fileURLToPath} from 'node:url';
import {stores, query} from './stores.mjs';
import {random, shuffle} from './association-graph.mjs';

const raw = readFileSync(new URL('../data/probes.json', import.meta.url));
const probes = JSON.parse(raw);
const results = new URL('results.json', import.meta.url);
const score = (correct, total) => ({correct, total, accuracy:correct / total});

function teach(create, facts) {
  const store = create();
  for (const fact of facts) store.teach(...fact);
  return store;
}

// Paired cases share a store. No answers or raw text enter any of the stores.
function paired(rows) {
  const pairs = [];
  for (let i = 0; i < rows.length; i += 2) {
    const [a, b] = rows.slice(i, i+2);
    assert.deepEqual(a.facts, b.facts);
    assert.notEqual(a.path[0], b.path[0]);
    pairs.push([a, b]);
  }
  return pairs;
}
const pilot = paired(probes.pilot);
const corrections = paired(probes.correction);
assert.equal(pilot.length, 120);

function pairedScore(create, pairs, intervention = s => s) {
  let correct = 0, pairedCorrect = 0, pairedTotal = 0;
  for (const [i, [a, b]] of pairs.entries()) {
    const store = intervention(teach(create, a.facts), i);
    const n = Number(query(store, a.path) === a.answer) + Number(query(store, b.path) === b.answer);
    correct += n;
    if (a.answer !== b.answer) {
      pairedTotal++;
      if (n === 2) pairedCorrect++;
    }
  }
  assert.equal(pairedTotal, 96);
  return {...score(correct, 2 * pairs.length), paired:pairedCorrect / pairedTotal, pairedCorrect, pairedTotal};
}

function evaluate(create) {
  const scores = {pilot:pairedScore(create, pilot)};
  for (const [name, rows] of Object.entries(probes)) {
    if (name === 'pilot') continue;
    let correct = 0;
    for (const {facts, path, answer} of rows) {
      if (query(teach(create, facts), path) === answer) correct++;
    }
    scores[name] = score(correct, rows.length);
  }
  scores.replay = pairedScore(create, corrections, s => {
    s.sleep();
    const restored = create();
    restored.load(JSON.parse(JSON.stringify(s.save())));
    return restored;
  });
  scores.interference = pairedScore(create, pilot, s => {
    for (let i = 0; i < 32; i++) s.teach('visitor' + (i%4), 'other' + Math.floor(i/4), 'item' + i);
    return s;
  });
  // Match the neural pilot's 25% erasure rate in aggregate. Two facts per
  // map mean half a payload per context, so sample half the contexts first.
  const rng = random(117);
  const selected = new Set(shuffle([...pilot.keys()], rng).slice(0, pilot.length / 2));
  const masks = pilot.map(() => Math.floor(rng() * 2**32));
  for (const [key, percent, cycles] of [['sleep',0,1], ['damage',25,0], ['repair',25,1], ['erased',100,1]]) {
    scores[key] = pairedScore(create, pilot, (s, i) => {
      const p = percent === 25 && create !== stores.recall ? (selected.has(i) ? 50 : 0) : percent;
      if (p) s.damage(p, masks[i]);
      for (let step = 0; step < cycles; step++) s.sleep();
      return s;
    });
  }
  return scores;
}

// Damage operates on native units. A logical KV entry / graph edge is one
// unit, while each of the 256 Recall cells is one independently erasable unit.
function retention(create) {
  const seeds = [];
  for (let seed = 1; seed <= 10; seed++) {
    const counts = {awake:0, consolidated:0, repaired:0, second:0, secondRepaired:0};
    const rng = random(Math.imul(seed, 0x9e3779b1));
    for (const pair of corrections) {
      const mask = Math.floor(rng() * 2**32);
      const next = Math.floor(rng() * 2**32);
      function surviving(s) {
        return pair.reduce((n, {path, answer}) => {
          const got = query(s, path);
          assert.ok(got === null || got === answer, 'Read a stale or unrelated payload.');
          return n + Number(got === answer);
        }, 0);
      }
      const awake = teach(create, pair[0].facts);
      awake.damage(50, mask);
      counts.awake += surviving(awake);
      const consolidated = teach(create, pair[0].facts);
      consolidated.sleep();
      consolidated.damage(50, mask);
      counts.consolidated += surviving(consolidated);
      const repair = create();
      repair.load(consolidated.save());
      repair.sleep();
      counts.repaired += surviving(repair);
      consolidated.damage(50, next);
      repair.damage(50, next);
      counts.second += surviving(consolidated);
      counts.secondRepaired += surviving(repair);
    }
    seeds.push({seed, ...counts});
  }
  const aggregate = {};
  for (const k of Object.keys(seeds[0])) {
    if (k !== 'seed') aggregate[k] = score(seeds.reduce((n, s) => n + s[k], 0), seeds.length * 240);
  }
  return {seeds, aggregate};
}

function benchmark(create) {
  const stored = pilot.map(([a]) => teach(create, a.facts));
  const snapshotBytes = Math.round(stored.reduce((n, s) => n + Buffer.byteLength(JSON.stringify(s.save())), 0) / stored.length);
  function time(rebuild) {
    const samples = [];
    let rounds = 1;
    function measure() {
      let correct = 0;
      const start = performance.now();
      for (let step = 0; step < rounds; step++) {
        for (const [i, pair] of pilot.entries()) {
          const s = rebuild ? teach(create, pair[0].facts) : stored[i];
          for (const row of pair) correct += Number(query(s, row.path) === row.answer);
        }
      }
      const elapsed = performance.now() - start;
      assert.equal(correct, rounds * 240);
      return elapsed;
    }
    // Calibrate on complete passes to avoid sub-millisecond timing of Maps.
    while (measure() < 40 && rounds < 1024) rounds *= 2;
    for (let rep = 0; rep < 5; rep++) samples.push(measure());
    const medianMs = samples.toSorted((a, b) => a - b)[2];
    return {rounds, samplesMs:samples, medianMs};
  }
  const reads = time(false);
  const endToEnd = time(true);
  return {
    readsPerSecond:Math.round(240 * reads.rounds * 1000 / reads.medianMs),
    contextsPerSecond:Math.round(120 * endToEnd.rounds * 1000 / endToEnd.medianMs),
    snapshotBytes, reads, endToEnd
  };
}

function measure(name) {
  const create = stores[name];
  const scores = evaluate(create);
  const damage = retention(create);
  // Retain the identical write policy, placements and copies, disabling only
  // prototype replay in sleep(). This is an ablation of the explicit store.
  if (name === 'recall') damage.copiesOnly = retention(() => create({mode:'copies-only'})).aggregate;
  const performance = benchmark(create);
  const {maxRSS, userCPUTime, systemCPUTime} = process.resourceUsage();
  performance.peakProcessKiB = maxRSS;
  performance.processCpuSeconds = (userCPUTime + systemCPUTime) / 1e6;
  return {scores, damage, performance};
}

if (process.argv[2] === '--worker') {
  const name = process.argv[3];
  assert.ok(Object.hasOwn(stores, name));
  process.stdout.write(JSON.stringify(measure(name)));
} else {
  const write = process.argv[2] === '--write';
  const expected = write ? null : JSON.parse(readFileSync(results));
  const report = {
    input:'privileged structured triples and relation paths',
    probeSha256:createHash('sha256').update(raw).digest('hex'),
    node:process.version, platform:process.platform, cpu:cpus()[0].model, models:{}
  };
  if (!write) assert.equal(expected.probeSha256, report.probeSha256);
  for (const name of Object.keys(stores)) {
    const child = execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--worker', name]);
    const row = report.models[name] = JSON.parse(child);
    if (!write) {
      assert.deepEqual(row.scores, expected.models[name].scores);
      assert.deepEqual(row.damage, expected.models[name].damage);
    }
    console.log(name, row.scores.pilot, row.damage.aggregate, row.performance.readsPerSecond, 'reads/s');
  }
  if (write) writeFileSync(results, JSON.stringify(report, null, 2) + '\n');
}
