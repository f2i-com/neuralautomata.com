'use strict';
// Node runtime for Language NCA 2.14 — imports frozen 2.9 MiniLM weights & encoder
// without touching or mutating anything in experiments/language-nca-2.9/.
const path = require('node:path');

const LAB214 = path.resolve(__dirname, '..');
const LAB29 = path.resolve(LAB214, '../language-nca-2.9');

if (!globalThis.ContextWeights) {
  require(path.join(LAB29, 'chat/context-weights.js'));
}
if (!globalThis.ChatContext) {
  require(path.join(LAB29, 'chat/context.js'));
}

const Ledger214 = require('./ledger214.js');
const Retrieve214 = require('./retrieve214.js');
const Answer214 = require('./answer214.js');

function createRuntime({encode = null} = {}) {
  const encodeSafe = Retrieve214.createEncoder(encode || (t => globalThis.ChatContext.encode(t)));
  const ledger = Ledger214.createLedger();

  return {
    ledger,
    encodeSafe,
    ingestDocument: spec => ledger.ingestDocument(spec),
    replaceParagraph: spec => ledger.replaceParagraph(spec),
    withdrawDocument: spec => ledger.withdrawDocument(spec),
    restoreDocument: docId => ledger.restoreDocument(docId),
    undo: () => ledger.undo(),
    ask(question, {reader = 'combined_214', ...opts} = {}) {
      if (reader === 'passage_only') return Answer214.answerPassageOnly(ledger, question, encodeSafe, opts);
      if (reader === 'records_only') return Answer214.answerRecordsOnly(ledger, question, encodeSafe, opts);
      if (reader === 'combined_214') return Answer214.answerCombined214(ledger, question, encodeSafe, opts);
      throw new Error('Unknown reader: ' + reader);
    },
    compareReaders(question, opts = {}) {
      return {
        passage_only: Answer214.answerPassageOnly(ledger, question, encodeSafe, opts),
        records_only: Answer214.answerRecordsOnly(ledger, question, encodeSafe, opts),
        combined_214: Answer214.answerCombined214(ledger, question, encodeSafe, opts)
      };
    }
  };
}

module.exports = {
  createRuntime,
  Ledger214,
  Retrieve214,
  Answer214,
  LAB214,
  LAB29
};
