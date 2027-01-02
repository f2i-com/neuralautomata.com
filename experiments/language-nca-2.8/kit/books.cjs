'use strict';
// Local evaluation fixtures only. The reader sees no answer keys or offsets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {books,questions} = require('./rubric.json');
const sha = str=>createHash('sha256').update(str).digest('hex');

const exploratory = {
  alice:['Who does Alice follow?', 'Who owns Dinah?', 'What is the name of Alice’s cat?',
    'Who stole the tarts?', 'Why does Alice follow the White Rabbit?', 'Who made the tarts?',
    'Where does the Duchess live?', 'How does the story end?'],
  austen:['Where does Mr. Darcy live?', 'Where does Darcy live?', 'Who lives at Pemberley?',
    'Who does Elizabeth Bennet marry?', 'Who does Jane Bennet marry?', 'Who is Elizabeth’s sister?',
    'Who owns Pemberley?', 'Where does Elizabeth live?', 'Why does Elizabeth reject Darcy?',
    'Who visited Netherfield?']
};

function edition(book,dir) {
  assert(Object.hasOwn(books,book),'Unknown edition');
  const raw = fs.readFileSync(path.join(dir,book+'.txt'),'utf8').replace(/\r/g,'');
  const start = raw.search(/^chapter /im);
  const stop = raw.search(/^end of (the )?project gutenberg/im);
  assert(start>=0 && stop>start,'Missing edition boundaries');
  const paragraphs = raw.slice(start,stop).trim().split(/\n\s*\n/).map(s=>s.trim().replace(/\s+/g,' '));
  const plain = paragraphs.join('\n\n');
  const anchors = new Map();
  let chapter=0, index=0, offset=0;
  for (const paragraph of paragraphs) {
    if (/^chapter /i.test(paragraph)) {
      chapter++;
      index=0;
    } else {
      const id = chapter+'.'+(++index);
      anchors.set(id,{paragraph:id,start:offset,end:offset+paragraph.length,sha256:sha(paragraph)});
    }
    offset+=paragraph.length+2;
  }
  const observed = {sha256:sha(plain),words:plain.split(/\s+/).length,utf16:plain.length,chapters:chapter};
  assert.deepEqual(observed,books[book],book+' edition mismatch');
  for (const q of questions.filter(q=>q.book===book))
    for (const a of q.anchors) assert.deepEqual(anchors.get(a.paragraph),a,'Invalid anchor for '+q.id);
  return plain;
}

function fixture(book,dir=path.join(__dirname,'runs')) {
  const plain = edition(book,dir);
  const middle = plain.indexOf('\n\n',Math.floor(plain.length/2));
  assert(middle>0);
  // Keep the original paragraph break after the middle insertion for exact offset parity.
  const claims = ['Orla trusts Vera.','Noor lives in Hobart.','Iris lives in Darwin.','Vera lives in Perth.'];
  const text = [claims.slice(0,2).join(' '),plain.slice(0,middle),claims[2],plain.slice(middle),claims[3]].join('\n\n');
  const citations = claims.map(s=>{
    const at = text.indexOf(s);
    assert(at>=0 && at===text.lastIndexOf(s),'Marker collision');
    return [at,at+s.length];
  });
  const probe = (question,value,...ids)=>({question,action:'ANSWER',values:[value],spans:ids.map(i=>citations[i])});
  const probes = [
    probe('Who does Orla trust?','Vera',0),
    probe('Where does Noor live?','Hobart',1),
    probe('Where does Iris live?','Darwin',2),
    probe('Where does Vera live?','Perth',3),
    probe('Where does the person Orla trusts live?','Perth',0,3)
  ];
  return {plain,text,natural:exploratory[book].slice(),probes};
}
module.exports = {fixture};
if (require.main===module) for (const book of Object.keys(books)) {
  const {natural,probes} = fixture(book,process.argv[2]);
  const anchors = questions.filter(q=>q.book===book).flatMap(q=>q.anchors).length;
  console.log(book,books[book].words,'words,',anchors,'anchors verified,',natural.length,'exploratory questions,',probes.length,'markers');
}
