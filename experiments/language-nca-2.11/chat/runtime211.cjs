'use strict';
const path = require('node:path');
const LAB29 = path.resolve(__dirname, '../../language-nca-2.9');
const LAB210 = path.resolve(__dirname, '../../language-nca-2.10');
const LAB211 = path.resolve(__dirname, '..');

// 1. Load frozen 2.9 foundation modules untouched
const books = require(path.join(LAB29, 'book/runtime.cjs'));
for (const mod of [
  'vectors.js', 'continual.js', 'profiles.js', 'controller.js', 'store.js',
  'policies.js', 'policy.js', 'learning.js', 'words.js', 'writer.js',
  'intent-weights.js', 'intent.js', 'conversation.js', 'contrast-weights.js',
  'contrast.js', 'composer-weights.js', 'composer.js', 'slots.js', 'conditions.js',
  'context-weights.js', 'context.js', 'pair-weights.js', 'pair.js', 'meaning.js', 'worker.js'
]) {
  require(path.join(LAB29, 'chat', mod));
}

// 2. Load frozen 2.10 modules untouched for direct side-by-side comparison
require(path.join(LAB210, 'chat/pair210.js'));
require(path.join(LAB210, 'chat/meaning210.js'));
require(path.join(LAB210, 'chat/controller210.js'));
require(path.join(LAB210, 'chat/worker210.js'));

// 3. Load 2.11 modules on top
require('./pair-weights211.js');
require('./pair211.js');
require('./meaning211.js');
require('./controller211.js');
require('./worker211.js');

module.exports = {
  start211: (options = {}) => ChatApp211.create({bookFactory: books.start, ...options}),
  respond211: ChatApp211.respond,
  start210: (options = {}) => ChatApp210.create({bookFactory: books.start, ...options}),
  respond210: ChatApp210.respond,
  start29: (options = {}) => ChatApp.create({bookFactory: books.start, ...options}),
  respond29: ChatApp.respond,
  LAB29, LAB210, LAB211
};
