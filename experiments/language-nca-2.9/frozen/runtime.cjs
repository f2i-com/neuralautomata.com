'use strict';
const books=require('../book/runtime.cjs');
require('../chat/vectors.js');require('../chat/continual.js');require('../chat/profiles.js');require('../chat/controller.js');require('./store.js');
require('../chat/policies.js');require('../chat/policy.js');require('../chat/learning.js');
require('../chat/words.js');require('../chat/writer.js');
require('../chat/intent-weights.js');require('../chat/intent.js');require('./conversation.js');require('../chat/contrast-weights.js');require('./contrast.js');require('../chat/composer-weights.js');require('../chat/composer.js');require('./slots.js');require('./conditions.js');require('./worker.js');
module.exports={start:(options={})=>ChatApp.create({bookFactory:books.start,...options}),respond:ChatApp.respond};
