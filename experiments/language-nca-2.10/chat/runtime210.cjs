'use strict';
const path = require('node:path');
const LAB29 = path.resolve(__dirname, '../../language-nca-2.9');

// Load frozen 2.9 foundation modules (encoder, pair MLP weights, continual, profiles, store, writer, conversation, guard)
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

// Load 2.10 modules on top (leaving 2.9's ChatPair / ChatMeaning / ChatController / ChatApp untouched for side-by-side comparison!)
require('./pair210.js');
require('./meaning210.js');
require('./controller210.js');
require('./worker210.js');

module.exports = {
  start210: (options = {}) => ChatApp210.create({bookFactory: books.start, ...options}),
  respond210: ChatApp210.respond,
  start29: (options = {}) => ChatApp.create({bookFactory: books.start, ...options}),
  respond29: ChatApp.respond,
  LAB29
};
