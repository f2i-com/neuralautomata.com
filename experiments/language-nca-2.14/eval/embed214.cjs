'use strict';
// Collision-safe local MiniLM embedding cache for Language NCA 2.14.
// Keys every cache file by SHA-256 of dataset bytes + 2.9/chat/context.js + 2.9/chat/context-weights.js.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const LAB214 = path.resolve(__dirname, '..');
const LAB29 = path.resolve(LAB214, '../language-nca-2.9');
const RUNS = path.join(LAB214, 'runs');

if (!globalThis.ContextWeights) require(path.join(LAB29, 'chat/context-weights.js'));
if (!globalThis.ChatContext) require(path.join(LAB29, 'chat/context.js'));

const Ledger214 = require('../reader/ledger214.js');

const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');
const CODE_SIG = sha(Buffer.concat([
  fs.readFileSync(path.join(LAB29, 'chat/context.js')),
  fs.readFileSync(path.join(LAB29, 'chat/context-weights.js')),
])).slice(0, 16);

function addSubwindowsIfOverlong(text, outSet) {
  const s = String(text || '').trim();
  if (!s) return;
  outSet.add(s);
  // Check token length cheaply using ChatContext.tokenize so subwindows are also cached
  if (!globalThis.ChatContext.tokenize(s)) {
    const words = s.split(/\s+/);
    const win = 32, step = 24;
    for (let i = 0; i < words.length; i += step) {
      const sub = words.slice(i, i + win).join(' ');
      if (sub) outSet.add(sub);
      if (i + win >= words.length) break;
    }
  }
}

function collectCorpusStrings(corpus) {
  const out = new Set();
  for (const fam of corpus.families || []) {
    for (const doc of fam.documents || []) {
      const paras = Array.isArray(doc.paragraphs) ? doc.paragraphs : String(doc.text || '').split(/\r?\n\r?\n+/);
      const text = paras.join('\n\n');
      let cursor = 0;
      for (const p of paras) {
        const start = cursor, end = cursor + p.length;
        cursor = end + 2;
        for (const s of Ledger214.splitSentencesUTF16(text, start, end)) {
          addSubwindowsIfOverlong(s.quote, out);
        }
      }
    }
    const edit = fam.events && fam.events.paragraphEdit;
    if (edit && edit.newParagraph) {
      const p = String(edit.newParagraph);
      for (const s of Ledger214.splitSentencesUTF16(p, 0, p.length)) {
        addSubwindowsIfOverlong(s.quote, out);
      }
    }
    for (const q of fam.questions || []) {
      if (q.question) addSubwindowsIfOverlong(q.question, out);
    }
  }
  return [...out].sort();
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

  const corpus = JSON.parse(fs.readFileSync(abs, 'utf8'));
  const texts = collectCorpusStrings(corpus);
  const encoded = [];
  let totalFloats = 0;
  for (const text of texts) {
    const x = globalThis.ChatContext.encode(text);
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
    return globalThis.ChatContext.encode(text);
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

module.exports = {load, writeCache, cachePath, encoderFor, collectCorpusStrings, CODE_SIG, LAB29, LAB214};
