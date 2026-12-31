// Extra fixture written after implementing the grammar. Run without a build.
import assert from 'node:assert/strict';
import {extract,question,maxLength} from './read.mjs';

const passages=[
  ['Gita lives in New Delhi and works as a librarian. She enjoys hiking.',[
    ['Gita','city','New Delhi'],['Gita','job','librarian'],['Gita','hobby','hiking']]],
  ['Ravi is an artist. His pet is a parrot. He plays the flute.',[
    ['Ravi','job','artist'],['Ravi','pet','parrot'],['Ravi','instrument','flute']]],
  ['Lee is based in Hong Kong. They play drums and also have a hamster.',[
    ['Lee','city','Hong Kong'],['Lee','instrument','drums'],['Lee','pet','hamster']]],
  ['Amélie owns a dog named Rex. Her best friend is Zoë.',[
    ['Amélie','pet','dog'],['Amélie','friend','Zoë']]],
  ['Correction: Tess has moved to Wellington.',[['Tess','city','Wellington',true]]],
  ['Elio’s instrument is the banjo. Elio is friends with Carmen.',[
    ['Elio','instrument','banjo'],['Elio','friend','Carmen']]],
  ['Inez lives in São Paulo, works as an architect, and plays the saxophone.',[
    ['Inez','city','São Paulo'],['Inez','job','architect'],['Inez','instrument','saxophone']]],
  ['Hana has a rabbit. Her hobby is baking. Actually, Hana now works as a teacher.',[
    ['Hana','pet','rabbit'],['Hana','hobby','baking'],['Hana','job','teacher',true]]],
  ['Jude lives in Leeds and Noor lives in York. Their hobby is gardening.',[
    ['Jude','city','Leeds'],['Noor','city','York']],1],
  ['Ria’s friend is Alex. They have a cat.',[['Ria','friend','Alex']],1],
  ['Kim plays guitar. Lin might live in Milan. She is a pilot.',[['Kim','instrument','guitar']],2],
  ['Mae plays chess. Dale currently works as a nurse.',[['Dale','job','nurse']],1],
  ['Xiang is a chef. He plays the oboe. She owns a puppy.',[
    ['Xiang','job','chef'],['Xiang','instrument','oboe']],1],
  ['Oliver lives in Leeds. Oliver lives in York.',[['Oliver','city','Leeds'],['Oliver','city','York']]],
  ['Nell is a baker and has a cat. Her instrument is piano.',[
    ['Nell','job','baker'],['Nell','pet','cat'],['Nell','instrument','piano']]]
];
const blocked=[
  'She is a doctor.', 'They play the saxophone.', 'His hobby is painting.', 'His friend is Jess.',
  'June and Riley live in Hobart.', 'Perhaps Jun owns a dog.', 'It is likely Eli lives in Paris.',
  'Chris might be a musician.', 'Sam is probably a teacher.', 'Morgan used to live in Oslo.',
  'I think Casey plays the piano.', 'Arun does not own a turtle.', 'Ada doesn’t live in Melbourne.',
  'Daisy has no dog.', 'Milo never plays the violin.', 'Elena lives in Oslo or Lisbon.',
  'If Nik is a teacher, Nik lives in Adelaide.', 'Chi is a friend of Bea.', 'Gus is a coach for Tim.',
  'Alex plays cricket.', 'Jamie plays the lead.', 'Beth likes a cat.', 'Zoe said Dana works as a vet.',
  'Eden lives in Paris but owns a dog.', 'Leo plays the piano and might own a cat.',
  'Is Jade a baker?', 'Milan’s age is twelve.', 'Olive’s friend is Olive.', 'Ada plays the flute?',
  'Eli moved to Brighton yesterday.', 'Hana lives in London during summer.', 'Every child has a dog.'
];
const queries=[
  ['Where does Tess currently live?','Tess','city'],
  ['What city does Sam live in?','Sam','city'],
  ['What is Rory’s occupation?','Rory','job'],
  ['What does Indi do for a living?','Indi','job'],
  ['What musical instrument does Hana play?','Hana','instrument'],
  ['Which instrument does Quinn play?','Quinn','instrument'],
  ['What kind of pet does Min have?','Min','pet'],
  ['What pet does Cora own?','Cora','pet'],
  ['What does Max do for fun?','Max','hobby'],
  ['Tell me Ren’s favourite hobby.','Ren','hobby'],
  ['Who is Sol friends with?','Sol','friend'],
  ['Who is Uma’s best friend?','Uma','friend']
];
const invalid=[
  'Does Lee own a cat?', 'What does he play?', 'Where will Priya live?', 'Where did Mira live?',
  'What did June do?', 'Who is their friend?', 'Where does Jess work?', 'What is Lin’s pet called?',
  'What does Rin dislike?', 'Where do Ash and Tim live?', 'What is Bo’s age?', 'Where does Ada’s friend live?'
];
let proposals=0;
for(const [source,expected,skips=0] of passages){
  const r=extract(source);
  assert.deepEqual(r.proposals.map(f=>[f.subject,f.relation,f.value,f.correction]),
    expected.map(([s,k,v,c=false])=>[s,k,v,c]),source);
  for(const f of r.proposals)assert.ok(f.source&&source.includes(f.source));
  proposals+=expected.length;
  assert.equal(r.skipped.length,skips,source);
}
for(const text of blocked)assert.deepEqual(extract(text),{proposals:[],skipped:[text]},text);
for(const [s,subject,relation] of queries)assert.deepEqual(question(s),{subject,relation},s);
for(const s of invalid)assert.equal(question(s),null,s);
const overflow='Rio has a dog. '+'x'.repeat(maxLength);
assert.deepEqual(extract(overflow),{proposals:[],skipped:[overflow]});
assert.deepEqual(extract('   '),{proposals:[],skipped:[]});
console.log({passages:passages.length,proposals,blocked:blocked.length,queries:queries.length,invalid:invalid.length});
