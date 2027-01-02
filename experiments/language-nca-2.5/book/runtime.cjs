'use strict';
require('./store.js');require('./query.js');require('./worker.js');
module.exports.start=(options={})=>BookSession.create(async()=>require('../runtime.cjs').start(options),options);
