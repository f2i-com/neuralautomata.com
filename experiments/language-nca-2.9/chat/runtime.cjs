'use strict';
const books=require('../book/runtime.cjs');
require('./vectors.js');require('./continual.js');require('./profiles.js');require('./controller.js');require('./store.js');
require('./policies.js');require('./policy.js');require('./learning.js');
require('./words.js');require('./writer.js');
require('./intent-weights.js');require('./intent.js');require('./conversation.js');require('./contrast-weights.js');require('./contrast.js');require('./composer-weights.js');require('./composer.js');require('./slots.js');require('./conditions.js');require('./context-weights.js');require('./context.js');require('./pair-weights.js');require('./pair.js');require('./meaning.js');require('./worker.js');
module.exports={start:(options={})=>ChatApp.create({bookFactory:books.start,...options}),respond:ChatApp.respond};
