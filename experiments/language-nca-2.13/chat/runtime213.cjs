'use strict';
const path = require('node:path');
const LAB29 = path.resolve(__dirname, '../../language-nca-2.9');
const LAB210 = path.resolve(__dirname, '../../language-nca-2.10');

// Load frozen 2.9 foundation modules (never modified)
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

// Load read-only 2.10 comparative guard + personal-preference controller (never modified)
require(path.join(LAB210, 'chat/pair210.js'));
require(path.join(LAB210, 'chat/controller210.js'));

// Load 2.13 indexed continual-memory retrieval & contrastive negative-memory modules
const Index213Mod = require('./index213.js');
const ChatMeaning213Mod = require('./meaning213.js');
const ChatApp213Mod = require('./worker213.js');

module.exports = {
  start213: (options = {}) => ChatApp213Mod.create({bookFactory: books.start, ...options}),
  respond213: ChatApp213Mod.respond,
  Index213: Index213Mod,
  ChatMeaning213: ChatMeaning213Mod,
  ChatApp213: ChatApp213Mod,
  start29: (options = {}) => ChatApp.create({bookFactory: books.start, ...options}),
  respond29: ChatApp.respond,
  LAB29,
  LAB210
};
