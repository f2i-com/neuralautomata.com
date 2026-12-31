// Tiny offline causal LM. Prompt and generated tokens share the same
// vocabulary. No stored questions, answer keys or Recall data are needed.
import {config, weights} from './weights.mjs';

const {width: D, layers, heads, vocab, context} = config;
const size = D / heads;
const scale = 1 / Math.sqrt(size);
const token = weights['token.weight'], position = weights['pos.weight'];
function pair(key) {
  return {w: weights[key + '.weight'], b: weights[key + '.bias']};
}
const blocks = [];
for (let i = 0; i < layers; i++) {
  const prefix = 'blocks.' + i + '.';
  blocks.push({
    a: pair(prefix + 'a'), qkv: pair(prefix + 'qkv'), mix: pair(prefix + 'mix'),
    b: pair(prefix + 'b'), expand: pair(prefix + 'expand'), contract: pair(prefix + 'contract')
  });
}
const final = pair('final'), head = pair('head');
const invalid = 'Use a short sentence about one person, with at most five lookups.';
const ids = new Map(vocab.map((word,i)=>[word,i]));
// Only the wrapper can insert the three slot tokens, not the user.
function encode(prompt) {
  const words=prompt.toLowerCase().trim().replace(/'s\b/g," 's").replace(/,/g,' ').trim().split(/\s+/);
  if (words.length>31 || words.filter(w=>w==='$').length!==1) throw Error(invalid);
  return ['<q>', ...words, '<plan>'].map(word => {
    if (!ids.has(word)) throw Error(invalid);
    return ids.get(word);
  });
}

function linear(x, {w, b}) {
  const y = new Array(b.length);
  for (let i = 0, k = 0; i < y.length; i++) {
    let v = b[i];
    for (let j = 0; j < x.length; j++) v += w[k++] * x[j];
    y[i] = v;
  }
  return y;
}

function norm(x, {w, b}) {
  let mean = 0, variance = 0;
  for (let i = 0; i < D; i++) mean += x[i];
  mean /= D;
  for (let i = 0; i < D; i++) variance += (x[i] - mean) * (x[i] - mean);
  const inv = 1 / Math.sqrt(variance / D + 1e-5);
  const y = new Array(D);
  for (let i = 0; i < D; i++) y[i] = (x[i] - mean) * inv * w[i] + b[i];
  return y;
}

// Each cached vector contains one token's queries, keys and values. Only
// past and present tokens enter attention. Caches live for one call to plan.
function attend(qkv, cache) {
  cache.push(qkv);
  const mixed = new Array(D).fill(0);
  const scores = new Array(cache.length);
  for (let h = 0; h < D; h += size) {
    let peak = -Infinity;
    for (let j = 0; j < cache.length; j++) {
      let dot = 0;
      for (let d = h; d < h + size; d++) dot += qkv[d] * cache[j][D + d];
      scores[j] = dot * scale;
      if (scores[j] > peak) peak = scores[j];
    }
    let total = 0;
    for (let j = 0; j < scores.length; j++) {
      scores[j] = Math.exp(scores[j] - peak);
      total += scores[j];
    }
    for (let j = 0; j < cache.length; j++) {
      const weight = scores[j] / total;
      for (let d = h; d < h + size; d++) mixed[d] += weight * cache[j][2 * D + d];
    }
  }
  return mixed;
}

function step(id, pos, cache) {
  const x = new Array(D);
  for (let i = 0; i < D; i++) x[i] = token[id * D + i] + position[pos * D + i];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const qkv = linear(norm(x, block.a), block.qkv);
    const attn = linear(attend(qkv, cache[i]), block.mix);
    for (let d = 0; d < D; d++) x[d] += attn[d];
    const f = linear(norm(x, block.b), block.expand);
    for (let j = 0; j < f.length; j++) if (f[j] < 0) f[j] = 0;
    const y = linear(f, block.contract);
    for (let d = 0; d < D; d++) x[d] += y[d];
  }
  return x;
}

// Only the lowest token probability is displayed. It is not a truth estimate.
export function decode(prompt) {
  const cache = blocks.map(() => []);
  let pos = 0, x;
  for (const id of encode(prompt)) x = step(id, pos++, cache);
  const tokens = [];
  let confidence = 1;
  for (let n = 0; n < 7; n++) {
    const scores = linear(norm(x, final), head);
    let best = 0;
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
    let mass = 0;
    for (let i = 0; i < scores.length; i++) mass += Math.exp(scores[i] - scores[best]);
    confidence = Math.min(confidence, 1 / mass);
    tokens.push(vocab[best]);
    if (vocab[best] === '<stop>') break;
    x = step(best, pos++, cache);
  }
  return {tokens, confidence};
}

export function plan(prompt){
  const {tokens,confidence}=decode(prompt);
  const [op,...terms]=tokens.slice(0,-1);
  if(tokens.at(-1)!=='<stop>'||!['@read','@write','@correct','@reject'].includes(op)||
     !Number.isFinite(confidence)||!terms.every(k=>['@friend','@mentor','@city','@preference','@job'].includes(k)))
    throw Error(invalid);
  const fields=terms.map(k=>k.slice(1));
  const operation=op.slice(1);
  if(operation==='read'){
    if(fields.length<1||fields.length>5||!fields.slice(0,-1).every(f=>f==='friend'||f==='mentor'))throw Error(invalid);
  }else if(terms.length!==(operation==='reject'?0:1))throw Error(invalid);
  return {operation,fields,confidence};
}
