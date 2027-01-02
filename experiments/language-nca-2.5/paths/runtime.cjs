'use strict';
// Give Paths its own worker globals so the 2.5 control can run alongside it.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const viewer = path.join(__dirname, '..', 'viewer');
const context = vm.createContext({module:{exports:{}}, console, crypto:webcrypto, queueMicrotask});
context.self = context;

function one(text, before, after) {
  if (text.split(before).length !== 2) throw Error('Unexpected reader source for '+before);
  return text.replace(before, after);
}
function load(name) {
  const filename = path.join(name==='discourse.js' ? __dirname : viewer, name);
  let src = fs.readFileSync(filename, 'utf8');
  if (name==='saved.js') {
    src = one(src, '"lnca25-reading"', '"lnca25-paths-reading"');
    src = one(src, '"reading25"', '"reading25-paths"');
  }
  if (name==='worker.js') src = one(src, 'Language NCA 2.5', 'Language NCA 2.5 · Paths');
  new vm.Script(src, {filename}).runInContext(context);
}

for (const script of ['reader','saved','weights','order','motion-weights','motion','semantic-weights',
  'semantic','walk','replies','event-weights','events','lessons','scope-weights','scope','attribution',
  'speech-weights','discourse','worker']) load(script+'.js');

exports.start = async (options={}) => {
  const dispatch = context.module.exports.createDispatch(options);
  await dispatch({type:'init'});
  return async request => structuredClone(await dispatch(request));
};
