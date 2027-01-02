'use strict';
const books=require('../book/runtime.cjs');
require('./vectors.js');require('./continual.js');require('./profiles.js');require('./controller.js');require('./store.js');
require('./policies.js');require('./policy.js');require('./learning.js');
require('./words.js');require('./writer.js');
require('./intent-weights.js');require('./intent.js');require('./conversation.js');require('./worker.js');
module.exports={start:(options={})=>ChatApp.create({bookFactory:books.start,...options}),respond:ChatApp.respond};
