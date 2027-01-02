// Inference process. No labels, IDs, pair metadata or prior state enter reply().
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {reply} = require('../controller.js');
const inputs = require('./inputs.json');
const verify = process.argv.includes('--verify');
const rows = inputs.slice();
let seed = 11;
for (let i = rows.length - 1; i > 0; i--) {
  seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
  const j = seed % (i + 1);
  [rows[i], rows[j]] = [rows[j], rows[i]];
}
for (const [filename, context] of [['predictions.json',true],['last.json',false]]) {
  const predictions = rows.map(({id, history, message}) => {
    const {primary, questionCount, values, evidence, text} = reply({history:context ? history : [],message});
    return {id,primary,questionCount,values,evidence,text};
  });
  const file = path.join(__dirname, filename);
  if (verify) assert.deepEqual(predictions, JSON.parse(fs.readFileSync(file,'utf8')), filename);
  else fs.writeFileSync(file, JSON.stringify(predictions,null,2)+'\n');
  console.log(verify?'Verified':'Wrote',filename,predictions.length,'turns');
}
