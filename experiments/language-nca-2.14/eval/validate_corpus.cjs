'use strict';
// Standalone pure-schema corpus validator for Language NCA 2.14 (ZERO reader heuristics!).
// Safe for blind corpus authors to run on eval/reserve214.json to verify schema,
// date invariants, lifecycle stages, category balance, and unique UTF-16 quote spans.
const fs = require('node:fs');
const crypto = require('node:crypto');

const ALLOWED_CATEGORIES = new Set([
  'current_feature',
  'version_and_exception',
  'absent_capability',
  'post_edit_selective',
  'post_withdrawal',
  'bitemporal',
  'prompt_injection'
]);

const ALLOWED_STAGES = new Set(['initial', 'after_edit', 'after_withdrawal']);
const ALLOWED_KINDS = new Set(['manual', 'amendment', 'errata', 'notice']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function validateCorpus(filePath) {
  const raw = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(raw).digest('hex');
  const data = JSON.parse(raw.toString('utf8'));
  const errors = [];
  const check = (cond, msg) => { if (!cond) errors.push(msg); };

  check(data.schemaVersion === '2.14-v1', 'schemaVersion must be "2.14-v1"');
  check(data.split === 'dev' || data.split === 'reserve', 'split must be "dev" or "reserve"');
  check(Array.isArray(data.families) && data.families.length >= 2, 'families must be a non-empty array');

  const isReserve = data.split === 'reserve';
  if (isReserve) {
    check(data.families.length >= 10, `reserve must have >= 10 families (got ${data.families.length})`);
  }

  const seenFamilyIds = new Set();
  const seenDevices = new Set();
  const seenQuestionIds = new Set();
  const categoryCounts = {};
  for (const c of ALLOWED_CATEGORIES) categoryCounts[c] = 0;

  let totalQuestions = 0;

  for (const fam of data.families || []) {
    const fid = fam.familyId;
    check(typeof fid === 'string' && fid.trim().length > 0, 'familyId required');
    check(!seenFamilyIds.has(fid), `duplicate familyId: ${fid}`);
    seenFamilyIds.add(fid);

    check(typeof fam.device === 'string' && fam.device.trim().length >= 3, `${fid}: device name required`);
    check(!seenDevices.has(fam.device.toLowerCase()), `${fid}: duplicate device name ${fam.device}`);
    seenDevices.add(fam.device.toLowerCase());
    check(Array.isArray(fam.deviceAliases) && fam.deviceAliases.length >= 1, `${fid}: deviceAliases required`);

    check(Array.isArray(fam.documents) && fam.documents.length >= 3, `${fid}: need at least 3 documents (v1 manual, v2 amendment, dated errata)`);

    const docMap = new Map();
    let hasV1 = false, hasV2 = false, hasErrata = false;
    for (const doc of fam.documents || []) {
      check(typeof doc.docId === 'string' && !docMap.has(doc.docId), `${fid}: unique docId required (${doc.docId})`);
      check(ALLOWED_KINDS.has(doc.kind), `${fid}/${doc.docId}: invalid kind ${doc.kind}`);
      check(/^v\d+$/.test(doc.version), `${fid}/${doc.docId}: version must be v1/v2/...`);
      check(Array.isArray(doc.appliesToVersions) && doc.appliesToVersions.length >= 1, `${fid}/${doc.docId}: appliesToVersions required`);
      check(ISO_DATE.test(doc.validFrom), `${fid}/${doc.docId}: validFrom must be YYYY-MM-DD`);
      check(doc.validTo === null || ISO_DATE.test(doc.validTo), `${fid}/${doc.docId}: validTo must be null or YYYY-MM-DD`);
      check(ISO_DATE.test(doc.recordedAt), `${fid}/${doc.docId}: recordedAt must be YYYY-MM-DD`);
      check(Array.isArray(doc.paragraphs) && doc.paragraphs.length >= 1, `${fid}/${doc.docId}: non-empty paragraphs array required`);
      for (let i = 0; i < (doc.paragraphs || []).length; i++) {
        check(typeof doc.paragraphs[i] === 'string' && doc.paragraphs[i].trim().length >= 15, `${fid}/${doc.docId}: paragraph ${i} too short or invalid`);
      }
      if (doc.kind === 'manual' && doc.version === 'v1') hasV1 = true;
      if (doc.kind === 'amendment' && doc.version === 'v2') hasV2 = true;
      if (doc.kind === 'errata') {
        hasErrata = true;
        check(doc.recordedAt > doc.validFrom, `${fid}/${doc.docId}: retroactive errata must have recordedAt > validFrom`);
      }
      docMap.set(doc.docId, doc);
    }
    check(hasV1 && hasV2 && hasErrata, `${fid}: must include v1 manual, v2 amendment, and retroactive errata`);

    // Simulate exact revision texts across initial -> after_edit -> after_withdrawal
    const revTexts = new Map(); // `${docId}@${rev}` -> text
    for (const [docId, doc] of docMap.entries()) {
      revTexts.set(`${docId}@1`, doc.paragraphs.join('\n\n'));
    }

    const edit = fam.events && fam.events.paragraphEdit;
    check(edit && docMap.has(edit.docId), `${fid}: events.paragraphEdit with valid docId required`);
    if (edit && docMap.has(edit.docId)) {
      const targetDoc = docMap.get(edit.docId);
      check(Number.isInteger(edit.paragraphIndex) && edit.paragraphIndex >= 0 && edit.paragraphIndex < targetDoc.paragraphs.length,
        `${fid}: invalid paragraphEdit.paragraphIndex`);
      check(ISO_DATE.test(edit.recordedAt), `${fid}: paragraphEdit.recordedAt must be YYYY-MM-DD`);
      check(typeof edit.newParagraph === 'string' && edit.newParagraph.trim().length >= 15, `${fid}: paragraphEdit.newParagraph required`);
      check(edit.newParagraph !== targetDoc.paragraphs[edit.paragraphIndex], `${fid}: newParagraph must differ from original`);
      const nextParas = targetDoc.paragraphs.map((p, idx) => idx === edit.paragraphIndex ? edit.newParagraph : p);
      revTexts.set(`${edit.docId}@2`, nextParas.join('\n\n'));
    }

    const wd = fam.events && fam.events.withdrawal;
    check(wd && docMap.has(wd.docId), `${fid}: events.withdrawal with valid docId required`);
    if (wd) {
      check(ISO_DATE.test(wd.withdrawnAt), `${fid}: withdrawal.withdrawnAt must be YYYY-MM-DD`);
    }

    // Validate questions
    check(Array.isArray(fam.questions) && fam.questions.length >= 10, `${fid}: at least 10 questions required`);
    const famCats = {};
    for (const q of fam.questions || []) {
      totalQuestions++;
      check(typeof q.id === 'string' && !seenQuestionIds.has(q.id), `${fid}: unique question id required (${q.id})`);
      seenQuestionIds.add(q.id);
      check(ALLOWED_CATEGORIES.has(q.category), `${q.id}: invalid category ${q.category}`);
      check(ALLOWED_STAGES.has(q.stage), `${q.id}: invalid stage ${q.stage}`);
      check(typeof q.question === 'string' && q.question.trim().length >= 10, `${q.id}: question text required`);
      check(q.expectedAction === 'ANSWER' || q.expectedAction === 'ABSTAIN', `${q.id}: expectedAction must be ANSWER or ABSTAIN`);

      categoryCounts[q.category] = (categoryCounts[q.category] || 0) + 1;
      famCats[q.category] = (famCats[q.category] || 0) + 1;

      if (q.category === 'post_edit_selective') {
        check(q.stage === 'after_edit', `${q.id}: post_edit_selective must use stage "after_edit"`);
      }
      if (q.category === 'post_withdrawal') {
        check(q.stage === 'after_withdrawal', `${q.id}: post_withdrawal must use stage "after_withdrawal"`);
      }

      if (q.expectedAction === 'ANSWER') {
        check(Array.isArray(q.expectedAnswerAny) && q.expectedAnswerAny.length >= 1, `${q.id}: expectedAnswerAny required for ANSWER`);
        check(Array.isArray(q.expectedEvidence) && q.expectedEvidence.length >= 1, `${q.id}: expectedEvidence required for ANSWER`);
        for (const ev of q.expectedEvidence || []) {
          const key = `${ev.docId}@${ev.revision}`;
          const text = revTexts.get(key);
          check(typeof text === 'string', `${q.id}: expectedEvidence ${key} does not exist`);
          if (q.stage === 'after_withdrawal' && wd && ev.docId === wd.docId) {
            errors.push(`${q.id}: expectedEvidence cites withdrawn doc ${ev.docId} at after_withdrawal stage!`);
          }
          if (q.stage === 'initial' && ev.revision !== 1) {
            errors.push(`${q.id}: initial stage cannot cite revision ${ev.revision}`);
          }
          if (q.stage !== 'initial' && edit && ev.docId === edit.docId && ev.revision !== 2) {
            errors.push(`${q.id}: after_edit/after_withdrawal for edited doc ${ev.docId} must cite revision 2 (got ${ev.revision})`);
          }
          if (typeof text === 'string') {
            check(typeof ev.quote === 'string' && ev.quote.length >= 10, `${q.id}: expectedEvidence.quote too short`);
            const idx = text.indexOf(ev.quote);
            check(idx >= 0, `${q.id}: expectedEvidence.quote not found verbatim in ${key}: "${ev.quote}"`);
            if (idx >= 0) {
              const second = text.indexOf(ev.quote, idx + 1);
              check(second === -1, `${q.id}: expectedEvidence.quote is ambiguous (appears multiple times in ${key})`);
            }
          }
        }
      } else {
        check(!q.expectedEvidence || q.expectedEvidence.length === 0, `${q.id}: ABSTAIN question must have empty expectedEvidence`);
      }
    }

    if (isReserve) {
      for (const c of ALLOWED_CATEGORIES) {
        check((famCats[c] || 0) >= 2, `${fid}: reserve family must have >= 2 questions in category ${c} (got ${famCats[c] || 0})`);
      }
    }
  }

  if (isReserve) {
    check(totalQuestions >= 120, `reserve must have >= 120 total questions (got ${totalQuestions})`);
  }

  return {
    ok: errors.length === 0,
    filePath,
    sha256,
    split: data.split,
    families: (data.families || []).length,
    totalQuestions,
    categoryCounts,
    errors
  };
}

if (require.main === module) {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node eval/validate_corpus.cjs <path-to-corpus.json>');
    process.exit(2);
  }
  const res = validateCorpus(target);
  if (!res.ok) {
    console.error(`VALIDATION FAILED (${res.errors.length} errors) for ${target}:`);
    for (const e of res.errors.slice(0, 40)) console.error('  -', e);
    if (res.errors.length > 40) console.error(`  ... and ${res.errors.length - 40} more`);
    process.exit(1);
  }
  console.log(`VALID: ${res.split} corpus (${res.families} families, ${res.totalQuestions} questions)`);
  console.log('Categories:', JSON.stringify(res.categoryCounts));
  console.log('SHA-256:', res.sha256);
}

module.exports = {validateCorpus, ALLOWED_CATEGORIES, ALLOWED_STAGES};
