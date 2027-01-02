'use strict';
require('./store.js');require('./antecedent.js');require('./identity.js');require('./query.js');require('./worker.js');
module.exports.start=(options={})=>BookSession.create(async()=>require('../runtime.cjs').start({mini:true}),options);
