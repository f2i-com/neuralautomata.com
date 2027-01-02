'use strict';
// Keep the main worker independent of both frozen 2.5 readers.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const folders = {'events.js':'kit', 'discourse.js':'paths', 'conversation.js':'reader'};
const context = vm.createContext({module:{exports:{}}, console, crypto:webcrypto, queueMicrotask});
context.self = context;

function one(text, before, after) {
  if (text.split(before).length !== 2) throw Error('Unexpected reader source for '+before);
  return text.replace(before, after);
}
function load(name) {
  const filename = path.join(__dirname, folders[name] || 'viewer', name);
  let src = fs.readFileSync(filename, 'utf8');
  if (name==='saved.js') {
    src = one(src, '"lnca25-reading"', '"lnca25-main25-reading"');
    src = one(src, '"reading25"', '"reading25-main25"');
  }
  if (name==='discourse.js') {
    // As in build.py, preserve scope protection without creating an empty speaker.
    const guard = "if(op==='blocked'||op==='other')continue;";
    src = one(src, guard, guard+'\n   if(!speakers.length&&!listeners.length)continue;');
    src = one(src, 'predict,readFrame,tokens,lexical};', 'predict,readFrame,tokens,lexical,reply};');
  }
  new vm.Script(src, {filename}).runInContext(context);
}

for (const script of ['reader','saved','weights','order','motion-weights','motion','semantic-weights',
  'semantic','walk','replies','event-weights','events','lessons','scope-weights','scope','attribution',
  'speech-weights','discourse','conversation','worker']) load(script+'.js');

exports.start = async (options={}) => {
  const dispatch = context.module.exports.createDispatch(options);
  await dispatch({type:'init'});
  return async request => structuredClone(await dispatch(request));
};
