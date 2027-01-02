// The language gate decides whether a claim is supported and resolves names.
// This boundary checks the approved operation, literal evidence and XDB readback.
import {XDBService} from 'softn-xdb';

const FORMAT = 'lnca-xdb-1.8';
const PREFIX = 'lnca18';
// Storage-mode create rewrites a whole collection. Keep that work bounded.
const PAGE = 64;
const collection = seq => 'ledger-' + Math.floor((seq - 1) / PAGE);
const person = /^P(?:[0-9]|1[01])$/;
const fields = new Map([
  ['trusts', person], ['helps', person], ['follows', person],
  ['city', /^(?:Perth|Hobart|Sydney|Darwin)$/],
  ['colour', /^(?:red|blue|green|gold)$/],
  ['job', /^(?:doctor|artist|teacher|pilot)$/]
]);
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const index = x => Number.isSafeInteger(x) && x >= 0;
const letter = c => c !== undefined && /[\p{L}\p{M}\p{N}]/u.test(c);

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function span(pair, chars) {
  check(Array.isArray(pair) && pair.length === 2, 'Expected a literal span');
  const [a, b] = pair;
  check(index(a) && index(b) && a < b && b <= chars.length &&
        !letter(chars[a - 1]) && !letter(chars[b]) && chars.slice(a, b).every(letter),
        'Expected a complete word at the given code point offsets');
  return [a, b];
}

function evidence(spans, text, op, field, value) {
  const retract = op === 'RETRACT';
  if (retract && spans === null) return null;
  check(object(spans), 'Expected person and value spans');
  const chars = [...text];
  const p = retract && spans.person === null ? null : span(spans.person, chars);
  const v = retract && spans.value === null ? null : span(spans.value, chars);
  if (p && v) check(p[1] <= v[0] || v[1] <= p[0], 'Overlapping evidence spans');
  if (!retract && fields.get(field) !== person)
    check(chars.slice(...v).join('').toLowerCase() === value.toLowerCase(),
          'Literal value does not match the action');
  return {person: p, value: v};
}

function event(d, seq) {
  check(object(d) && Object.hasOwn(d, 'action'), 'Missing decision action');
  if (d.action === null) return null;
  check(Object.hasOwn(d, 'approved') && d.approved === true, 'Unapproved XDB operation');
  const {action, year, text} = d;
  check(Array.isArray(action) && action.length === 5 &&
        [...action].every(x => typeof x === 'string'), 'Invalid action');
  const [op, source, who, field, value] = action;
  check(/^S[0-3]$/.test(source) && person.test(who) && fields.has(field),
        'Invalid source, person or field');
  check((op === 'WRITE' && fields.get(field).test(value)) ||
        (op === 'RETRACT' && value === 'Unknown'), 'Invalid operation or value');
  check(year === null || (index(year) && year >= 1000 && year <= 9999), 'Invalid effective year');
  check(typeof text === 'string' && text.trim().length > 0, 'Missing original text');
  const spans = evidence(d.spans, text, op, field, value);
  const row = {seq, action: [...action], year, text, spans, approved: true};
  if (Object.hasOwn(d, 'trial')) {
    check(index(d.trial), 'Invalid trial');
    row.trial = d.trial;
  }
  return row;
}

function read(db, items, count) {
  check(items.size === Math.ceil(count / PAGE), 'Wrong number of XDB collections');
  const events = [];
  for (let first = 1; first <= count; first += PAGE) {
    const name = collection(first);
    check(typeof items.get(PREFIX + ':' + name) === 'string', 'Missing XDB collection');
    const records = db.getAllRaw(name);
    check(records.length === Math.min(PAGE, count - first + 1), 'Damaged XDB collection');
    for (const record of records) {
      const seq = events.length + 1;
      check(record.id === 'event-' + seq && record.collection === name && record.deleted === false &&
            record.created_at === record.updated_at && typeof record.created_at === 'string' &&
            Number.isFinite(Date.parse(record.created_at)) && Object.keys(record).length === 6,
            'Damaged XDB record');
      const row = event(record.data, seq);
      check(row && record.data.seq === seq && Object.keys(record.data).length === Object.keys(row).length &&
            (row.spans === null || Object.keys(record.data.spans).length === 2), 'Invalid ledger event');
      events.push(row);
    }
  }
  const status = db.getStorageStatus();
  check(status.state === 'ready' && !status.pendingWrites && !status.issues.length,
        'XDB did not confirm the operation');
  return events;
}

export async function apply(image, decisions) {
  check(image === null || (object(image) && image.format === FORMAT && index(image.count) &&
        object(image.items) && Object.keys(image).length === 3), 'Invalid XDB image');
  check(Array.isArray(decisions), 'Expected an array of decisions');
  const count = image === null ? 0 : image.count;
  const pending = [];
  for (const decision of decisions) {
    const row = event(decision, count + pending.length + 1);
    if (row) pending.push(row);
  }
  // A failed check discards this private copy. Neither the caller's object nor
  // any persistent backing store changes during validation, append or readback.
  const items = new Map(Object.entries(image === null ? {} : image.items));
  const storage = {
    get length() { return items.size; },
    key: i => [...items.keys()][i] ?? null,
    getItem: key => items.get(key) ?? null,
    setItem: (key, data) => items.set(key, data),
    removeItem: key => items.delete(key)
  };
  const db = new XDBService(storage, PREFIX, 'language', {backend: 'storage'});
  try {
    await db.isReady;
    let events = read(db, items, count);
    if (pending.length) {
      for (const row of pending) db.create(collection(row.seq), row, {id: 'event-' + row.seq});
      const expected = events.concat(pending);
      events = read(db, items, expected.length);
      check(JSON.stringify(events) === JSON.stringify(expected), 'XDB readback differs from approved events');
    }
    return {image: {format: FORMAT, count: events.length, items: Object.fromEntries(items)}, events};
  } finally {
    db.destroy();
  }
}
