// Language NCA 2.13: Compact, Reversible Local Continual-Memory Index.
// Two-stage retrieval foundation using frozen 2.9 MiniLM 384-d normalized vectors:
//  - Flat Int8-quantised sentence-vector slab (384 bytes + 4-byte float scale per vector)
//  - Lexical inverted bucket index (content-word lemma postings)
//  - O(1) exact normalized-phrase lookup table
//  - Per-lesson contrastive negative-memory index (strictly scoped to owning lesson!)
// Supports instant O(1) add/edit/undo/delete with swap-with-last compaction and
// explicit zero-fill scrubbing (proving zero leftover ghosts after forgetLesson).
(function(root) {
'use strict';

const DIM = 384;
const DEFAULT_K = 16;
const DEFAULT_LEX_SLOTS = 4;

const utf8Bytes = s => {
  if (typeof Buffer !== 'undefined') return Buffer.byteLength(String(s || ''), 'utf8');
  return new TextEncoder().encode(String(s || '')).byteLength;
};

function quantise(vec) {
  let maxAbs = 0;
  for (let i = 0; i < DIM; i++) {
    const a = Math.abs(vec[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const scale = maxAbs > 0 ? maxAbs / 127 : 1;
  const inv = maxAbs > 0 ? 127 / maxAbs : 0;
  const q = new Int8Array(DIM);
  for (let i = 0; i < DIM; i++) {
    let v = Math.round(vec[i] * inv);
    if (v > 127) v = 127;
    else if (v < -127) v = -127;
    q[i] = v;
  }
  return {q, scale};
}

function dotInt8(q, slab, offset) {
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
  for (let i = 0; i < DIM; i += 8) {
    const o = offset + i;
    s0 += q[i] * slab[o] + q[i + 1] * slab[o + 1];
    s1 += q[i + 2] * slab[o + 2] + q[i + 3] * slab[o + 3];
    s2 += q[i + 4] * slab[o + 4] + q[i + 5] * slab[o + 5];
    s3 += q[i + 6] * slab[o + 6] + q[i + 7] * slab[o + 7];
  }
  return s0 + s1 + s2 + s3;
}

function contentTokens(text) {
  const w = root.ChatContrast ? root.ChatContrast.words(text) : Continual.key(text).split(' ').filter(Boolean);
  return [...new Set(w)];
}

// Growable flat Int8 vector slab with O(1) swap-with-last deletion & zero-fill scrubbing.
class VectorSlab {
  constructor(initialCap = 64) {
    this.cap = Math.max(16, initialCap);
    this.count = 0;
    this.data = new Int8Array(this.cap * DIM);
    this.scales = new Float32Array(this.cap);
    this.ownerSlots = new Int32Array(this.cap); // maps vector slot -> lesson slot
    this.exampleIds = new Array(this.cap).fill(null); // null for anchor, else example id
    this.slotKeys = new Array(this.cap).fill(null); // unique key `${lessonId}:${exampleId||'anchor'}`
    this.keyToPos = new Map();
  }

  _grow(minCap) {
    let nextCap = this.cap;
    while (nextCap < minCap) nextCap *= 2;
    const nextData = new Int8Array(nextCap * DIM);
    nextData.set(this.data.subarray(0, this.count * DIM));
    const nextScales = new Float32Array(nextCap);
    nextScales.set(this.scales.subarray(0, this.count));
    const nextOwners = new Int32Array(nextCap);
    nextOwners.set(this.ownerSlots.subarray(0, this.count));
    const nextEx = new Array(nextCap).fill(null);
    const nextKeys = new Array(nextCap).fill(null);
    for (let i = 0; i < this.count; i++) {
      nextEx[i] = this.exampleIds[i];
      nextKeys[i] = this.slotKeys[i];
    }
    this.cap = nextCap;
    this.data = nextData;
    this.scales = nextScales;
    this.ownerSlots = nextOwners;
    this.exampleIds = nextEx;
    this.slotKeys = nextKeys;
  }

  add(slotKey, ownerSlot, exampleId, vec) {
    const existing = this.keyToPos.get(slotKey);
    const {q, scale} = quantise(vec);
    if (existing !== undefined) {
      this.data.set(q, existing * DIM);
      this.scales[existing] = scale;
      this.ownerSlots[existing] = ownerSlot;
      this.exampleIds[existing] = exampleId;
      return existing;
    }
    if (this.count >= this.cap) this._grow(this.count + 1);
    const pos = this.count++;
    this.data.set(q, pos * DIM);
    this.scales[pos] = scale;
    this.ownerSlots[pos] = ownerSlot;
    this.exampleIds[pos] = exampleId;
    this.slotKeys[pos] = slotKey;
    this.keyToPos.set(slotKey, pos);
    return pos;
  }

  removeByKey(slotKey) {
    const pos = this.keyToPos.get(slotKey);
    if (pos === undefined) return false;
    const last = this.count - 1;
    if (pos !== last) {
      const movedKey = this.slotKeys[last];
      this.data.copyWithin(pos * DIM, last * DIM, (last + 1) * DIM);
      this.scales[pos] = this.scales[last];
      this.ownerSlots[pos] = this.ownerSlots[last];
      this.exampleIds[pos] = this.exampleIds[last];
      this.slotKeys[pos] = movedKey;
      this.keyToPos.set(movedKey, pos);
    }
    // Explicitly zero-fill vacated slot so no forgotten bytes remain in slab!
    this.data.fill(0, last * DIM, (last + 1) * DIM);
    this.scales[last] = 0;
    this.ownerSlots[last] = -1;
    this.exampleIds[last] = null;
    this.slotKeys[last] = null;
    this.keyToPos.delete(slotKey);
    this.count--;
    return true;
  }

  reassignOwner(oldSlot, newSlot) {
    for (let i = 0; i < this.count; i++) {
      if (this.ownerSlots[i] === oldSlot) this.ownerSlots[i] = newSlot;
    }
  }

  clear() {
    this.data.fill(0);
    this.scales.fill(0);
    this.ownerSlots.fill(-1);
    this.exampleIds.fill(null);
    this.slotKeys.fill(null);
    this.keyToPos.clear();
    this.count = 0;
  }

  activeBytes() {
    return this.count * (DIM + 4); // 384 Int8 + 4 Float32 scale
  }
}

class Index213 {
  constructor(options = {}) {
    this.defaultK = options.k || DEFAULT_K;
    this.lexSlots = options.lexSlots ?? DEFAULT_LEX_SLOTS;
    // Dense lesson table (swap-with-last compaction -> dense integer slots 0..lessonCount-1)
    this.lessons = []; // array of lesson entries
    this.idToSlot = new Map(); // lesson.id -> dense slot index
    this.exactMap = new Map(); // Continual.key(phrase) -> lesson.id
    this.posSlab = new VectorSlab(options.initialCap || 64);
    this.negSlab = new VectorSlab(32);
    this.inverted = new Map(); // lemma -> Set<lesson.id>
    this.lessonTokens = new Map(); // lesson.id -> Set<lemma>
    this.lessonVecKeys = new Map(); // lesson.id -> {pos: string[], neg: string[]}
    // Reusable scratch buffers for zero-allocation Stage-1 shortlist scoring
    this._denseBuf = new Float32Array(64);
    this._lexHitBuf = new Int32Array(64);
    this._lexSeenSlots = new Int32Array(64);
    this._version = 0;
  }

  get activeCount() {
    return this.lessons.length;
  }

  has(id) {
    return this.idToSlot.has(id);
  }

  getLesson(id) {
    const slot = this.idToSlot.get(id);
    return slot === undefined ? null : this.lessons[slot];
  }

  _ensureScratch(n) {
    if (this._denseBuf.length >= n) return;
    let next = this._denseBuf.length;
    while (next < n) next *= 2;
    this._denseBuf = new Float32Array(next);
    this._lexHitBuf = new Int32Array(next);
    this._lexSeenSlots = new Int32Array(next);
  }

  _detachTokens(lessonId) {
    const prev = this.lessonTokens.get(lessonId);
    if (!prev) return;
    for (const tok of prev) {
      const bucket = this.inverted.get(tok);
      if (bucket) {
        bucket.delete(lessonId);
        if (bucket.size === 0) this.inverted.delete(tok);
      }
    }
    this.lessonTokens.delete(lessonId);
  }

  _attachTokens(lessonId, texts) {
    const set = new Set();
    for (const text of texts) {
      for (const tok of contentTokens(text)) set.add(tok);
    }
    this.lessonTokens.set(lessonId, set);
    for (const tok of set) {
      let bucket = this.inverted.get(tok);
      if (!bucket) {
        bucket = new Set();
        this.inverted.set(tok, bucket);
      }
      bucket.add(lessonId);
    }
  }

  _detachVectors(lessonId) {
    const keys = this.lessonVecKeys.get(lessonId);
    if (!keys) return;
    for (const k of keys.pos) this.posSlab.removeByKey(k);
    for (const k of keys.neg) this.negSlab.removeByKey(k);
    this.lessonVecKeys.delete(lessonId);
  }

  // O(1) insert or update of a single active lesson (preserving Continual.active uniqueness by phrase key).
  upsertLesson(lesson, encode = ChatContext.encode) {
    const phraseKey = Continual.key(lesson.phrase);
    // If another lesson ID currently owns this exact normalized phrase, supersede it cleanly.
    const priorId = this.exactMap.get(phraseKey);
    if (priorId && priorId !== lesson.id) {
      this.removeLesson(priorId);
    }

    let slot = this.idToSlot.get(lesson.id);
    const cloned = {
      ...lesson,
      scope: lesson.scope === 'situation' ? 'situation' : 'event',
      meanings: (lesson.meanings || []).map(m => ({...m}))
    };

    if (slot === undefined) {
      slot = this.lessons.length;
      this.lessons.push(cloned);
      this.idToSlot.set(lesson.id, slot);
      this._ensureScratch(this.lessons.length);
    } else {
      // Remove old exact key if phrase changed
      const oldKey = Continual.key(this.lessons[slot].phrase);
      if (oldKey !== phraseKey && this.exactMap.get(oldKey) === lesson.id) {
        this.exactMap.delete(oldKey);
      }
      this.lessons[slot] = cloned;
      this._detachTokens(lesson.id);
      this._detachVectors(lesson.id);
    }

    this.exactMap.set(phraseKey, lesson.id);

    const posKeys = [];
    const negKeys = [];
    const posTexts = [cloned.phrase];

    const anchorEnc = encode(cloned.phrase);
    if (anchorEnc?.vector) {
      const k = `${lesson.id}:anchor`;
      this.posSlab.add(k, slot, null, anchorEnc.vector);
      posKeys.push(k);
    }

    for (const ex of cloned.meanings) {
      const enc = encode(ex.text);
      if (!enc?.vector) continue;
      if (ex.same) {
        const k = `${lesson.id}:pos:${ex.id}`;
        this.posSlab.add(k, slot, ex.id, enc.vector);
        posKeys.push(k);
        posTexts.push(ex.text);
      } else {
        const k = `${lesson.id}:neg:${ex.id}`;
        this.negSlab.add(k, slot, ex.id, enc.vector);
        negKeys.push(k);
      }
    }

    this.lessonVecKeys.set(lesson.id, {pos: posKeys, neg: negKeys});
    this._attachTokens(lesson.id, posTexts);
    this._version++;
    return cloned;
  }

  // O(1) complete deletion with swap-with-last compaction and explicit zero-fill scrubbing.
  removeLesson(id) {
    const slot = this.idToSlot.get(id);
    if (slot === undefined) return false;
    const removed = this.lessons[slot];
    const phraseKey = Continual.key(removed.phrase);
    if (this.exactMap.get(phraseKey) === id) this.exactMap.delete(phraseKey);

    this._detachTokens(id);
    this._detachVectors(id);

    const lastSlot = this.lessons.length - 1;
    if (slot !== lastSlot) {
      const moved = this.lessons[lastSlot];
      this.lessons[slot] = moved;
      this.idToSlot.set(moved.id, slot);
      // Update ownerSlot pointers ONLY for moved lesson's vectors (O(examples), typically 1!)
      const movedKeys = this.lessonVecKeys.get(moved.id);
      if (movedKeys) {
        for (const k of movedKeys.pos) {
          const p = this.posSlab.keyToPos.get(k);
          if (p !== undefined) this.posSlab.ownerSlots[p] = slot;
        }
        for (const k of movedKeys.neg) {
          const p = this.negSlab.keyToPos.get(k);
          if (p !== undefined) this.negSlab.ownerSlots[p] = slot;
        }
      }
    }
    this.lessons.pop();
    this.idToSlot.delete(id);
    this._version++;
    return true;
  }

  // Deterministic full rebuild from an ordered lesson ledger (matches Continual.active semantics).
  rebuild(lessons, encode = ChatContext.encode) {
    this.clear();
    const activeList = Continual.active(lessons || []);
    for (const l of activeList) this.upsertLesson(l, encode);
    return this;
  }

  clear() {
    this.lessons = [];
    this.idToSlot.clear();
    this.exactMap.clear();
    this.posSlab.clear();
    this.negSlab.clear();
    this.inverted.clear();
    this.lessonTokens.clear();
    this.lessonVecKeys.clear();
    this._version++;
  }

  // Fast Stage-1 negative-cosine check scoped strictly to one lesson's contrastive negative slab.
  maxNegativeCosine(lessonId, qVec, qScale) {
    const keys = this.lessonVecKeys.get(lessonId);
    if (!keys || !keys.neg.length) return -1;
    let best = -1;
    for (const k of keys.neg) {
      const p = this.negSlab.keyToPos.get(k);
      if (p === undefined) continue;
      const sim = dotInt8(qVec, this.negSlab.data, p * DIM) * qScale * this.negSlab.scales[p];
      if (sim > best) best = sim;
    }
    return best;
  }

  // Stage-1 Hybrid Shortlist Retrieval:
  //  1) Scan compact Int8 positive sentence-vector slab (384 int8 ops/vector)
  //  2) Sparse lexical inverted-bucket Dice scoring for lexically overlapping lessons
  //  3) Return top-K unique lessons (kDense dense + kLex lexical-hybrid)
  shortlist(message, encode = ChatContext.encode, options = {}) {
    const n = this.lessons.length;
    const K = Math.max(1, options.k ?? this.defaultK);
    const lexSlots = Math.min(options.lexSlots ?? this.lexSlots, Math.max(0, K - 1));
    const exactId = this.exactMap.get(Continual.key(message)) || null;
    if (!n) {
      return {
        candidates: [], exactId: null, scannedVectors: 0, activeLessons: 0,
        k: K, queryEnc: null, queryQ: null, queryScale: 0
      };
    }

    const queryEnc = encode(message);
    if (!queryEnc?.vector) {
      const fallback = [];
      if (exactId) {
        const l = this.getLesson(exactId);
        if (l) fallback.push({lesson: l, denseSim: 1, lexSim: 1, stage1Score: 1, via: 'exact'});
      }
      return {
        candidates: fallback, exactId, scannedVectors: 0, activeLessons: n,
        k: K, queryEnc: null, queryQ: null, queryScale: 0
      };
    }

    const {q: queryQ, scale: queryScale} = quantise(queryEnc.vector);
    this._ensureScratch(n);
    const denseBuf = this._denseBuf;
    const lexHitBuf = this._lexHitBuf;
    const lexSeen = this._lexSeenSlots;
    for (let i = 0; i < n; i++) denseBuf[i] = -2;

    // 1. Contiguous Int8 sentence-vector scan across all active positive vectors
    const posCount = this.posSlab.count;
    const slabData = this.posSlab.data;
    const slabScales = this.posSlab.scales;
    const ownerSlots = this.posSlab.ownerSlots;
    for (let i = 0; i < posCount; i++) {
      const sim = dotInt8(queryQ, slabData, i * DIM) * queryScale * slabScales[i];
      const slot = ownerSlots[i];
      if (sim > denseBuf[slot]) denseBuf[slot] = sim;
    }

    // 2. Sparse lexical inverted-bucket lookup
    const qToks = contentTokens(message);
    const qLen = qToks.length;
    let lexSeenCount = 0;
    for (let t = 0; t < qLen; t++) {
      const bucket = this.inverted.get(qToks[t]);
      if (!bucket) continue;
      for (const lid of bucket) {
        const slot = this.idToSlot.get(lid);
        if (slot === undefined) continue;
        if (lexHitBuf[slot] === 0) lexSeen[lexSeenCount++] = slot;
        lexHitBuf[slot]++;
      }
    }

    // Compute hybrid score for lexically overlapping lessons and reset scratch counts
    const lexCandidates = [];
    for (let i = 0; i < lexSeenCount; i++) {
      const slot = lexSeen[i];
      const hits = lexHitBuf[slot];
      lexHitBuf[slot] = 0;
      const lid = this.lessons[slot].id;
      const lLen = this.lessonTokens.get(lid)?.size || 1;
      const lexSim = (2 * hits) / (qLen + lLen);
      const dSim = denseBuf[slot] > -1.5 ? denseBuf[slot] : 0;
      lexCandidates.push({slot, denseSim: dSim, lexSim, hybrid: 0.70 * dSim + 0.30 * lexSim});
    }

    // Fast path when total active lessons <= K: return all sorted by denseSim
    if (n <= K) {
      const lexMap = new Map(lexCandidates.map(c => [c.slot, c.lexSim]));
      const all = [];
      for (let slot = 0; slot < n; slot++) {
        const dSim = denseBuf[slot] > -1.5 ? denseBuf[slot] : 0;
        const lSim = lexMap.get(slot) || 0;
        all.push({
          lesson: this.lessons[slot],
          denseSim: dSim,
          lexSim: lSim,
          stage1Score: dSim,
          via: lSim > 0 ? 'dense+lex' : 'dense'
        });
      }
      all.sort((a, b) => b.denseSim - a.denseSim);
      return {
        candidates: all, exactId, scannedVectors: posCount, activeLessons: n,
        k: K, queryEnc, queryQ, queryScale
      };
    }

    // 3. Maintain top-K dense slots (insertion into small sorted array of size K, O(N * log K) / O(N))
    const kDenseTarget = K;
    const topSlots = new Int32Array(kDenseTarget);
    const topVals = new Float32Array(kDenseTarget);
    let topLen = 0;
    let minVal = -Infinity;
    for (let slot = 0; slot < n; slot++) {
      const v = denseBuf[slot];
      if (topLen < kDenseTarget) {
        let j = topLen++;
        while (j > 0 && topVals[j - 1] < v) {
          topVals[j] = topVals[j - 1];
          topSlots[j] = topSlots[j - 1];
          j--;
        }
        topVals[j] = v;
        topSlots[j] = slot;
        minVal = topVals[topLen - 1];
      } else if (v > minVal) {
        let j = kDenseTarget - 1;
        while (j > 0 && topVals[j - 1] < v) {
          topVals[j] = topVals[j - 1];
          topSlots[j] = topSlots[j - 1];
          j--;
        }
        topVals[j] = v;
        topSlots[j] = slot;
        minVal = topVals[kDenseTarget - 1];
      }
    }

    // Reserve up to lexSlots for extra high-scoring lexical-hybrid hits not already in top (K - lexSlots) dense
    const lexMap = new Map(lexCandidates.map(c => [c.slot, c]));
    const picked = new Set();
    const candidates = [];

    const primaryDenseCount = Math.min(topLen, K - lexSlots);
    for (let i = 0; i < primaryDenseCount; i++) {
      const slot = topSlots[i];
      picked.add(slot);
      const lc = lexMap.get(slot);
      candidates.push({
        lesson: this.lessons[slot],
        denseSim: topVals[i],
        lexSim: lc ? lc.lexSim : 0,
        stage1Score: topVals[i],
        via: lc ? 'dense+lex' : 'dense'
      });
    }

    // Add up to lexSlots lexical-hybrid extras
    if (lexSlots > 0 && lexCandidates.length > 0) {
      lexCandidates.sort((a, b) => b.hybrid - a.hybrid);
      let addedLex = 0;
      for (let i = 0; i < lexCandidates.length && addedLex < lexSlots && candidates.length < K; i++) {
        const lc = lexCandidates[i];
        if (picked.has(lc.slot)) continue;
        picked.add(lc.slot);
        candidates.push({
          lesson: this.lessons[lc.slot],
          denseSim: lc.denseSim,
          lexSim: lc.lexSim,
          stage1Score: lc.hybrid,
          via: 'lexical'
        });
        addedLex++;
      }
    }

    // Backfill remaining slots up to K from dense topSlots
    for (let i = primaryDenseCount; i < topLen && candidates.length < K; i++) {
      const slot = topSlots[i];
      if (picked.has(slot)) continue;
      picked.add(slot);
      const lc = lexMap.get(slot);
      candidates.push({
        lesson: this.lessons[slot],
        denseSim: topVals[i],
        lexSim: lc ? lc.lexSim : 0,
        stage1Score: topVals[i],
        via: lc ? 'dense+lex' : 'dense'
      });
    }

    return {
      candidates, exactId, scannedVectors: posCount, activeLessons: n,
      k: K, queryEnc, queryQ, queryScale
    };
  }

  // Exact transparent memory footprint breakdown (bytes)
  stats() {
    const posVecBytes = this.posSlab.activeBytes();
    const negVecBytes = this.negSlab.activeBytes();
    let lexKeyBytes = 0;
    let lexPostings = 0;
    for (const [tok, set] of this.inverted.entries()) {
      lexKeyBytes += utf8Bytes(tok);
      lexPostings += set.size;
    }
    const lexicalIndexBytes = lexKeyBytes + lexPostings * 4;

    let exactMapBytes = 0;
    for (const key of this.exactMap.keys()) {
      exactMapBytes += utf8Bytes(key) + 4;
    }

    let ledgerMetaBytes = 0;
    for (const l of this.lessons) {
      ledgerMetaBytes += utf8Bytes(l.id) + utf8Bytes(l.phrase) + utf8Bytes(l.primary) + utf8Bytes(l.scope || 'event');
      for (const m of l.meanings || []) {
        ledgerMetaBytes += utf8Bytes(m.id) + utf8Bytes(m.text) + 1;
      }
    }

    const totalIndexBytes = posVecBytes + negVecBytes + lexicalIndexBytes + exactMapBytes;
    return {
      activeLessons: this.lessons.length,
      posVectors: this.posSlab.count,
      negVectors: this.negSlab.count,
      invertedTokens: this.inverted.size,
      invertedPostings: lexPostings,
      posVecBytes,
      negVecBytes,
      lexicalIndexBytes,
      exactMapBytes,
      totalIndexBytes,
      ledgerMetaBytes,
      totalWithLedgerBytes: totalIndexBytes + ledgerMetaBytes,
      bytesPerLesson: this.lessons.length ? +(totalIndexBytes / this.lessons.length).toFixed(1) : 0
    };
  }

  // Canonical order-independent audit record for verifying zero ghost leaks & exact restart equivalence.
  canonicalAudit() {
    const entries = this.lessons
      .map(l => {
        const keys = this.lessonVecKeys.get(l.id) || {pos: [], neg: []};
        const vecDigest = (slab, keyList) => [...keyList].sort().map(k => {
          const p = slab.keyToPos.get(k);
          const slice = Array.from(slab.data.subarray(p * DIM, (p + 1) * DIM));
          return {k, scale: Math.round(slab.scales[p] * 1e6) / 1e6, sum: slice.reduce((a, b) => a + b, 0), first8: slice.slice(0, 8)};
        });
        return {
          id: l.id,
          phrase: l.phrase,
          primary: l.primary,
          scope: l.scope || 'event',
          meanings: (l.meanings || []).map(m => ({id: m.id, text: m.text, same: m.same})).sort((a, b) => a.id.localeCompare(b.id)),
          tokens: [...(this.lessonTokens.get(l.id) || [])].sort(),
          posVecs: vecDigest(this.posSlab, keys.pos),
          negVecs: vecDigest(this.negSlab, keys.neg)
        };
      })
      .sort((a, b) => a.phrase.localeCompare(b.phrase) || a.id.localeCompare(b.id));

    // Verify vacated tail of slabs is strictly all-zero bytes
    let tailNonZero = 0;
    for (let i = this.posSlab.count * DIM; i < this.posSlab.data.length; i++) {
      if (this.posSlab.data[i] !== 0) tailNonZero++;
    }
    for (let i = this.negSlab.count * DIM; i < this.negSlab.data.length; i++) {
      if (this.negSlab.data[i] !== 0) tailNonZero++;
    }
    return {
      activeLessons: this.lessons.length,
      posVectors: this.posSlab.count,
      negVectors: this.negSlab.count,
      invertedTokens: this.inverted.size,
      exactKeys: this.exactMap.size,
      tailNonZero,
      entries
    };
  }
}

root.Index213 = Object.assign(Index213, {DIM, DEFAULT_K, DEFAULT_LEX_SLOTS, quantise, dotInt8, contentTokens});
if (typeof module !== 'undefined') module.exports = root.Index213;
})(globalThis);
