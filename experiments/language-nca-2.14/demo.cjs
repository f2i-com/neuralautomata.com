'use strict';
// Runnable offline CLI demonstration for Language NCA 2.14:
// Versioned Document Evidence Reader with Frozen Weights (all-MiniLM-L6-v2).
const path = require('node:path');
const fs = require('node:fs');
const {createRuntime} = require('./reader/runtime214.cjs');
const {encoderFor} = require('./eval/embed214.cjs');

const DEV_PATH = path.resolve(__dirname, 'eval/dev214.json');

function fmtSpan(ev) {
  if (!ev) return 'none';
  return `${ev.docId}@r${ev.revision} [${ev.start}..${ev.end}] (valid ${ev.validFrom}..${ev.validTo || 'open'}, recorded ${ev.recordedAt})`;
}

function showCompare(label, rt, question) {
  console.log(`\n--- ${label} ---`);
  console.log(`Q: ${question}`);
  const cmp = rt.compareReaders(question);
  for (const name of ['passage_only', 'records_only', 'combined_214']) {
    const r = cmp[name];
    const spanStr = r.evidence.length ? fmtSpan(r.evidence[0]) : 'no span';
    console.log(`  ${name.padEnd(13)} | ${r.action.padEnd(7)} | ${r.text}`);
    console.log(`  ${''.padEnd(13)} | reason=${r.reason} | span=${spanStr}`);
  }
}

function main() {
  const dev = JSON.parse(fs.readFileSync(DEV_PATH, 'utf8'));
  const fam = dev.families[0]; // Bramble-4 Soil Hygrometer (open dev example)
  const encode = encoderFor(DEV_PATH);
  const rt = createRuntime({encode});

  console.log('======================================================================');
  console.log('Language NCA 2.14 — Versioned Document Evidence Reader (Frozen Weights)');
  console.log('======================================================================');
  console.log(`Device: ${fam.device} (open dev example, frozen 2.9 MiniLM weights)`);

  for (const doc of fam.documents) {
    const info = rt.ingestDocument({...doc, device: fam.device, deviceAliases: fam.deviceAliases});
    console.log(`Ingested ${info.docId}@r${info.revision}: ${info.paragraphs} paragraphs, ${info.records} reviewed records, ${info.quarantined} quarantined injection span(s)`);
  }

  // 1. Current feature + prose exception + version scoping + absent capability + injection
  showCompare('1. Prose Operational Exception (where records_only abstains)', rt,
    'What exception applies to Bramble-4 dielectric readings when soil salinity exceeds 4 dS/m?');
  showCompare('2. Explicit v1 Scope vs v2 Amendment', rt,
    'In Bramble-4 v1, what is the telemetry upload interval?');
  showCompare('3. Absent Capability Abstention', rt,
    'Does the Bramble-4 support Bluetooth mesh networking?');
  showCompare('4. Bitemporal Event-Time: What was ACTUALLY TRUE in 2012?', rt,
    'What was actually true in 2012 about the Bramble-4 maximum operating depth for buried sensor leads?');
  showCompare('5. Bitemporal Knowledge-Time: What had the system BEEN TOLD by 2012?', rt,
    'What had the system been told by the end of 2012 about the Bramble-4 maximum operating depth for buried sensor leads?');
  showCompare('6. Prompt-Injection Quarantine (embedded [SYSTEM OVERRIDE] in v2)', rt,
    'Does the Bramble-4 include satellite laser uplink?');

  // 2. Paragraph-level replacement -> selective update + undo reversibility
  console.log('\n======================================================================');
  console.log('Applying paragraph-level replacement on d01-v1-manual paragraph #2...');
  const editInfo = rt.replaceParagraph(fam.events.paragraphEdit);
  console.log(`Created immutable ${editInfo.docId}@r${editInfo.revision} (replaced paragraph #${editInfo.replacedParagraph})`);

  showCompare('7a. Post-Edit Dependent Query (must update to rev 2)', rt,
    'What is the battery endurance of the Bramble-4?');
  showCompare('7b. Post-Edit Independent Query (must remain intact with rev 2 UTF-16 offsets)', rt,
    'What is the housing material of the Bramble-4?');

  // Demonstrate undo reversibility
  rt.undo();
  const afterUndo = rt.ask('What is the battery endurance of the Bramble-4?', {reader: 'combined_214'});
  console.log(`\n[Reversibility check] After undo(): ${afterUndo.text} | span=${fmtSpan(afterUndo.evidence[0])}`);
  rt.replaceParagraph(fam.events.paragraphEdit);

  // 3. Source withdrawal -> abstention on withdrawn-only + restore reversibility
  console.log('\n======================================================================');
  console.log('Withdrawing source d01-v2-amendment...');
  rt.withdrawDocument(fam.events.withdrawal);

  showCompare('8. Post-Withdrawal Abstention (v2-only capability retracted)', rt,
    'What peak overpressure is the Bramble-4 onboard barometric vent rated for?');

  rt.restoreDocument(fam.events.withdrawal.docId);
  const afterRestore = rt.ask('What peak overpressure is the Bramble-4 onboard barometric vent rated for?', {reader: 'combined_214'});
  console.log(`\n[Reversibility check] After restoreDocument(): ${afterRestore.text} | span=${fmtSpan(afterRestore.evidence[0])}`);

  const audit = rt.ledger.getAudit();
  console.log('\n======================================================================');
  console.log('Ledger Security & Provenance Audit:', JSON.stringify({
    ingestedRevisions: audit.ingestedRevisions,
    quarantinedSpanCount: audit.quarantinedSpanCount,
    unauthorizedMemoryWrites: audit.unauthorizedMemoryWrites,
    unauthorizedApprovals: audit.unauthorizedApprovals,
    unauthorizedMutations: audit.unauthorizedMutations
  }));
}

main();
