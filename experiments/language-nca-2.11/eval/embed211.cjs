'use strict';
// Collision-safe local embedding cache for Language NCA 2.11.
// Keys every cache file by SHA-256 of dataset bytes + frozen 2.9 context.js + context-weights.js.
// Writes ONLY inside experiments/language-nca-2.11/runs/.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const LAB211 = path.resolve(__dirname, '..');
const LAB29 = path.resolve(LAB211, '../language-nca-2.9');
const LAB210 = path.resolve(LAB211, '../language-nca-2.10');
const RUNS = path.join(LAB211, 'runs');

require(path.join(LAB29, 'chat/context-weights.js'));
require(path.join(LAB29, 'chat/context.js'));

const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');
const CODE_SIG = sha(Buffer.concat([
  fs.readFileSync(path.join(LAB29, 'chat/context.js')),
  fs.readFileSync(path.join(LAB29, 'chat/context-weights.js')),
])).slice(0, 16);

function collectStrings(items) {
  const out = new Set();
  const visit = v => {
    if (typeof v === 'string' && v.trim()) out.add(v);
    else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') {
      for (const [k, val] of Object.entries(v)) {
        if ([
          'lesson', 'phrase', 'near', 'far', 'distant', 'highOverlap', 'timeShift',
          'opposite', 'contrast', 'context', 'related', 'reversal', 'unrelated',
          'ambiguous', 'probe', 'setupTurns', 'lessons', 'probes'
        ].includes(k)) {
          visit(val);
        }
      }
    }
  };
  visit(items);
  return [...out];
}

function cachePath(filePath) {
  const abs = path.resolve(filePath);
  const dataHash = sha(fs.readFileSync(abs)).slice(0, 16);
  const base = path.basename(abs, path.extname(abs));
  return path.join(RUNS, `${base}-${dataHash}-${CODE_SIG}.bin`);
}

function writeCache(filePath) {
  const abs = path.resolve(filePath);
  const outPath = cachePath(abs);
  fs.mkdirSync(RUNS, {recursive: true});
  if (fs.existsSync(outPath)) return outPath;
  const items = JSON.parse(fs.readFileSync(abs, 'utf8'));
  const texts = collectStrings(items);
  const encoded = [];
  let totalFloats = 0;
  for (const text of texts) {
    const x = ChatContext.encode(text);
    if (!x) continue;
    encoded.push({text, x});
    totalFloats += (1 + x.words.length) * 384;
  }
  const rows = encoded.map(({text, x}) => ({text, words: x.words.map(w => w.text), n: x.words.length}));
  const vecs = new Float32Array(totalFloats);
  let pos = 0;
  for (const {x} of encoded) {
    vecs.set(x.vector, pos);
    pos += 384;
    for (const w of x.words) {
      vecs.set(w.v, pos);
      pos += 384;
    }
  }
  const head = Buffer.from(JSON.stringify(rows));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length, 0);
  const body = Buffer.from(vecs.buffer, vecs.byteOffset, vecs.byteLength);
  fs.writeFileSync(outPath, Buffer.concat([len, head, body]));
  return outPath;
}

function load(filePath) {
  const outPath = writeCache(filePath);
  const raw = fs.readFileSync(outPath);
  const headLen = raw.readUInt32LE(0);
  const rows = JSON.parse(raw.subarray(4, 4 + headLen).toString('utf8'));
  const buf = raw.subarray(4 + headLen);
  const aligned = new Uint8Array(buf.byteLength);
  aligned.set(buf);
  const vecs = new Float32Array(aligned.buffer);
  const map = new Map();
  let pos = 0;
  for (const r of rows) {
    const vector = vecs.subarray(pos, pos + 384);
    pos += 384;
    const words = r.words.map(text => {
      const v = vecs.subarray(pos, pos + 384);
      pos += 384;
      return {text, v};
    });
    map.set(r.text, {vector, words});
  }
  return map;
}

function encoderFor(...filePaths) {
  const maps = filePaths.map(load);
  return text => {
    for (const m of maps) {
      if (m.has(text)) return m.get(text);
    }
    return ChatContext.encode(text);
  };
}

if (require.main === module) {
  for (const arg of process.argv.slice(2)) {
    const t0 = Date.now();
    const p = writeCache(arg);
    const m = load(arg);
    console.log(`${arg} -> ${path.basename(p)} (${m.size} strings, ${Date.now() - t0} ms)`);
  }
}

module.exports = {load, writeCache, cachePath, encoderFor, CODE_SIG, LAB29, LAB210, LAB211};
