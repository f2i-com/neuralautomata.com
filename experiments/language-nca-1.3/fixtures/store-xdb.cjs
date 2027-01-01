// Optional SoftN SDK adapter. Runs offline with an explicitly supplied, trusted SDK checkout.
// The host persists the XDB storage image only after reading every event back from the service.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const esbuild = require('esbuild');
const sdk = process.env.SOFTN_SDK;
if (!sdk || !path.isAbsolute(sdk)) throw new Error('Set SOFTN_SDK to an absolute SoftN SDK root');
const src = path.join(sdk, 'packages/@softn/core/src/runtime/xdb-service.ts');
const request = JSON.parse(fs.readFileSync(0, 'utf8'));
const existing = request.storage;
if (existing !== null && (existing.format !== 'lnca-xdb-v1' || typeof existing.items !== 'object'))
  throw new Error('Invalid XDB image');
const items = new Map(Object.entries(existing?.items || {}));
const storage = {
  getItem: key => items.get(key) ?? null,
  setItem: (key, value) => items.set(key, value),
  removeItem: key => items.delete(key)
};

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lnca-xdb-'));
  const target = path.join(dir, 'service.cjs');
  try {
    esbuild.buildSync({entryPoints:[src], bundle:true, platform:'node', format:'cjs', outfile:target});
    const {XDBService} = require(target);
    const db = new XDBService(storage, 'lnca', 'language', {backend:'storage'});
    try {
      await db.isReady;
      for (const data of request.append) {
        if (data.v !== 1 || !Number.isSafeInteger(data.seq)) throw new Error('Unsupported event');
        db.create('ledger', data, {id:'event-'+data.seq});
      }
      const events = db.getAll('ledger').map(row => row.data).sort((a,b) => a.seq - b.seq);
      const status = db.getStorageStatus();
      if (status.state !== 'ready' || status.pendingWrites || status.issues.length)
        throw new Error('XDB is unavailable or degraded');
      if (existing && events.length !== existing.count + request.append.length)
        throw new Error('XDB lost events');
      process.stdout.write(JSON.stringify({events, storage:{
        format:'lnca-xdb-v1', count:events.length, items:Object.fromEntries(items)
      }}));
    } finally {
      db.destroy();
    }
  } finally {
    if (fs.existsSync(target)) fs.unlinkSync(target);
    fs.rmdirSync(dir);
  }
}
run().catch(err => { console.error(err.message); process.exitCode = 1; });
