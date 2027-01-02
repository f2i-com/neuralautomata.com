'use strict';
const path = require('node:path');
const LAB29 = path.resolve(__dirname, '../../language-nca-2.9');
const LAB210 = path.resolve(__dirname, '../../language-nca-2.10');

// Load frozen 2.9 + 2.10 runtime (leaving 2.9 and 2.10 completely untouched!)
const rt210 = require(path.join(LAB210, 'chat/runtime210.cjs'));
const books = require(path.join(LAB29, 'book/runtime.cjs'));

// Load 2.12 clarification engine and worker on top
require('./clarify212.js');
require('./worker212.js');

module.exports = {
  start212: (options = {}) => ChatApp212.create({bookFactory: books.start, ...options}),
  respond212: ChatApp212.respond,
  start210: rt210.start210,
  respond210: rt210.respond210,
  start29: rt210.start29,
  respond29: rt210.respond29,
  LAB29,
  LAB210
};
