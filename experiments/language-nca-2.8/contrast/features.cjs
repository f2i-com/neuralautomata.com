'use strict';
// Only strings reach feature extraction. No task ids, expected actions or split labels.
require('../chat/vectors.js');require('../chat/continual.js');require('../chat/contrast.js');
const messages=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(messages.map(t=>[ChatContrast.features(t),Array.from(Continual.encode(t))])));
