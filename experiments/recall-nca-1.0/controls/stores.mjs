// All three stores receive explicit triples and a path. No text parser or NCA.
import {createGrid} from '../pilot/original/replay/grid.mjs';
import {graph, bind, record, spread, rank, cut, shuffle, random} from './association-graph.mjs';

const key = s => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

// Keep each key's position when erasing it so repeated hits can miss old holes.
function hit(keys, percent, seed) {
  if (!(percent >= 0 && percent <= 100)) throw RangeError('Invalid damage percentage.');
  return shuffle(keys, random(seed)).slice(0, Math.round(keys.length * percent / 100));
}

function dictionary() {
  const id = (s, r) => JSON.stringify([key(s), key(r)]);
  let data = new Map();
  return {
    teach(s, r, v) { data.set(id(s, r), v); },
    read(s, r) { return data.get(id(s, r)) ?? null; },
    sleep() {},
    damage(percent, seed) {
      for (const k of hit([...data.keys()], percent, seed)) data.set(k, null);
    },
    save() { return [...data]; },
    load(rows) { data = new Map(rows); }
  };
}

// One bipartite graph per predicate. Prefixes distinguish the two roles even
// when e.g. "will knows will". The only subject -> value bindings are edges.
function associations() {
  let layers = new Map();
  function slot({network, labels}, label) {
    const i = labels.indexOf(label);
    if (i >= 0) return i;
    const free = labels.indexOf(null);
    if (free < 0) throw RangeError('Recall Association supports eight vertices per predicate.');
    bind(network, free, free);
    labels[free] = label;
    return free;
  }
  function unlink({network, labels}, i) {
    for (const j of rank(spread(network, i, 1), i)) {
      cut(network, i, j);
      if (!rank(spread(network, j, 1), j).length) labels[j] = null;
    }
  }
  return {
    teach(s, r, v) {
      const rel = key(r);
      if (!layers.has(rel)) layers.set(rel, {network:graph(), labels:Array(8).fill(null)});
      const layer = layers.get(rel);
      const source = 's:' + key(s);
      const target = 'v:' + v;
      const old = layer.labels.indexOf(source);
      const [prev] = old < 0 ? [] : rank(spread(layer.network, old, 1), old);
      const free = layer.labels.filter(label => label === null).length;
      const needed = Number(old < 0) + Number(!layer.labels.includes(target));
      const canReuse = prev !== undefined && rank(spread(layer.network, prev, 1), prev).length === 1;
      if (needed > free + Number(canReuse)) throw RangeError('Recall Association is full.');
      const i = slot(layer, source);
      if (prev !== undefined && layer.labels[prev] !== target) unlink(layer, i);
      record(layer.network, [i, slot(layer, target)]);
    },
    read(s, r) {
      const layer = layers.get(key(r));
      const i = layer?.labels.indexOf('s:' + key(s)) ?? -1;
      if (i < 0) return null;
      const [j] = rank(spread(layer.network, i, 1), i);
      return j === undefined ? null : layer.labels[j].slice(2);
    },
    sleep() {},
    damage(percent, seed) {
      const keys = [];
      for (const layer of layers.values()) layer.labels.forEach((label, i) => {
        if (label?.startsWith('s:')) keys.push([layer, i]);
      });
      for (const [layer, i] of hit(keys, percent, seed)) unlink(layer, i);
    },
    save() {
      return Array.from(layers, ([r, {network, labels}]) =>
        [r, labels.slice(), [...network.banks], [...network.weights]]);
    },
    load(rows) {
      layers = new Map(rows.map(([r, labels, banks, weights]) => {
        const network = graph();
        network.banks.set(banks);
        network.weights.set(weights);
        return [r, {network, labels:labels.slice()}];
      }));
    }
  };
}

export const stores = {recall:createGrid, kv:dictionary, graph:associations};

export function query(store, [subject, ...relations]) {
  if (!subject || !relations.length) throw Error('Empty query.');
  let value = subject;
  for (const r of relations) {
    value = store.read(value, r);
    if (value === null) break;
  }
  return value;
}
