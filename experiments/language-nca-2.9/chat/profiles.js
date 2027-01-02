// Portable data only. Schema and original fixtures live in dialogue/personas.
(function(root) {
'use strict';
const order = Object.freeze(['warmth','curiosity','humour','playfulness','sarcasm',
  'empathy','formality','verbosity','emoji_frequency']);
const preferences = ['allow_optional_followups','challenge_assumptions'];
const bytes = text => new TextEncoder().encode(text).byteLength;
function ensure(ok, message) {
  if (!ok) throw new Error(message);
}

// JSON.parse alone overwrites duplicate members. Scan only structural tokens and
// string literals after syntax validation. Unescape keys before comparing them.
function strictJSON(text) {
  ensure(typeof text === 'string', 'Expected JSON text.');
  const data = JSON.parse(text);
  const stack = [];
  for (const token of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}\[\]]/gu)) {
    const c = token[0][0];
    if (c === '{' || c === '[') {
      ensure(stack.length < 100, 'Too many nested values.');
      stack.push(new Set());
    } else if (c === '}' || c === ']') {
      stack.pop();
    } else if (token[1]) {
      const key = JSON.parse(token[0].slice(0, -token[1].length));
      ensure(!['__proto__','prototype','constructor'].includes(key), 'Unsafe member name.');
      ensure(!stack.at(-1).has(key), 'Duplicate JSON key.');
      stack.at(-1).add(key);
    }
  }
  return data;
}
function shape(obj, keys, label) {
  ensure(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(obj)) &&
    Reflect.ownKeys(obj).length === keys.length &&
    keys.every(k => Object.hasOwn(obj,k) && Object.hasOwn(Object.getOwnPropertyDescriptor(obj,k),'value')),
    'Missing or unexpected field in ' + label + '.');
}
function validate(obj) {
  shape(obj, ['schemaVersion','id','revision','name','traits','preferences'], 'profile');
  const {schemaVersion,id,revision,name,traits} = obj;
  ensure(schemaVersion === 1, 'Unsupported profile version.');
  ensure(typeof id === 'string' && /^[a-z][a-z0-9_-]{0,31}$/.test(id), 'Invalid profile ID.');
  ensure(Number.isInteger(revision) && revision >= 1 && revision <= 2147483647, 'Invalid revision.');
  ensure(typeof name === 'string' && [...name].length >= 1 && [...name].length <= 48 &&
         !/[\x00-\x1f\x7f<>]/.test(name), 'Invalid display name.');
  shape(traits, order, 'traits');
  shape(obj.preferences, preferences, 'preferences');
  const result = {schemaVersion,id,revision,name,traits:{},preferences:{}};
  for (const key of order) {
    const value = traits[key];
    ensure(Number.isFinite(value) && value >= 0 && value <= 1, 'Invalid trait ' + key + '.');
    result.traits[key] = value;
  }
  for (const key of preferences) {
    ensure(typeof obj.preferences[key] === 'boolean', 'Invalid preference ' + key + '.');
    result.preferences[key] = obj.preferences[key];
  }
  return result;
}
function parse(text) {
  ensure(typeof text === 'string' && bytes(text) <= 16384, 'Profile must be at most 16 KiB.');
  return validate(strictJSON(text));
}
function vector(obj) {
  const {traits} = validate(obj);
  return order.map(k => traits[k]);
}
function diff(before, after) {
  const a = before ? validate(before) : null, b = validate(after);
  const fields = ['id','name','revision', ...order.map(k => 'traits.' + k),
                  ...preferences.map(k => 'preferences.' + k)];
  const get = (p, field) => field.split('.').reduce((x, k) => x?.[k], p);
  return fields.map(field => ({field, before:get(a, field), after:get(b, field)}))
    .filter(row => row.before !== row.after);
}
const presets = Object.freeze([
  {"schemaVersion":1,"id":"alice","revision":1,"name":"Alice","traits":{"warmth":0.95,"curiosity":0.9,"humour":0.85,"playfulness":0.92,"sarcasm":0.7,"empathy":0.9,"formality":0.15,"verbosity":0.55,"emoji_frequency":0.35},"preferences":{"allow_optional_followups":true,"challenge_assumptions":true}},
  {"schemaVersion":1,"id":"supportive","revision":1,"name":"Supportive","traits":{"warmth":0.96,"curiosity":0.62,"humour":0.22,"playfulness":0.28,"sarcasm":0.02,"empathy":0.96,"formality":0.35,"verbosity":0.56,"emoji_frequency":0.14},"preferences":{"allow_optional_followups":true,"challenge_assumptions":false}},
  {"schemaVersion":1,"id":"professional","revision":1,"name":"Professional","traits":{"warmth":0.5,"curiosity":0.55,"humour":0.1,"playfulness":0.08,"sarcasm":0.01,"empathy":0.56,"formality":0.85,"verbosity":0.33,"emoji_frequency":0},"preferences":{"allow_optional_followups":false,"challenge_assumptions":true}}
].map(p => {
  const profile = validate(p);
  Object.freeze(profile.traits);
  Object.freeze(profile.preferences);
  return Object.freeze(profile);
}));
root.ChatProfiles = Object.freeze({presets, order, validate, parse, strictJSON, vector, diff});
if (typeof module !== 'undefined') module.exports = root.ChatProfiles;
})(globalThis);
