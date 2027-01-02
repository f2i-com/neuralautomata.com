'use strict';
const books=require('../book/runtime.cjs');
require('./profiles.js');require('./controller.js');require('./store.js');
require('./policies.js');require('./policy.js');require('./learning.js');
require('./words.js');require('./writer.js');
require('./worker.js');
module.exports={start:(options={})=>ChatApp.create({bookFactory:books.start,...options}),respond:ChatApp.respond};
