// Authored separately from the parser, before inspecting its grammar.
// A row is successful only when the full fact set AND the question match.
import {extract,question} from '../prose/read.mjs';
const cases=[
 ['Rhea lives in Brisbane. She plays the violin.', 'Where does Rhea live?', ['Rhea/city/Brisbane','Rhea/instrument/violin'], 'Rhea/city'],
 ['Kenji works as a teacher and has a dog.', 'What pet does Kenji have?', ['Kenji/job/teacher','Kenji/pet/dog'], 'Kenji/pet'],
 ['Dalia’s friend is Coral. Coral plays the piano.', 'Who is Dalia’s friend?', ['Dalia/friend/Coral','Coral/instrument/piano'], 'Dalia/friend'],
 ['Tara enjoys painting.', 'What is Tara’s hobby?', ['Tara/hobby/painting'], 'Tara/hobby'],
 ['Kito is a pilot. He lives in New York.', 'What does Kito do for work?', ['Kito/job/pilot','Kito/city/New York'], 'Kito/job'],
 ['Drew lives in Oslo and plays the flute.', 'Which instrument does Drew play?', ['Drew/city/Oslo','Drew/instrument/flute'],'Drew/instrument'],
 ['Juno works as an architect.', 'What is Juno’s job?', ['Juno/job/architect'],'Juno/job'],
 ['Ines calls Wellington home.', 'Where is Ines based?', ['Ines/city/Wellington'],'Ines/city'],
 ['Nell lives in Leeds. Actually, Nell lives in York.', 'Where does Nell live now?', ['Nell/city/Leeds','Nell/city/York'],'Nell/city'],
 ['Hugo has a cat. His hobby is reading.', 'What animal does Hugo own?', ['Hugo/pet/cat','Hugo/hobby/reading'],'Hugo/pet'],
 ['By day, Remy is a nurse.', 'What does Remy do?', ['Remy/job/nurse'],'Remy/job'],
 ['Olive’s instrument is the guitar.', 'What does Olive play?', ['Olive/instrument/guitar'],'Olive/instrument'],
 ['Fen used to live in Berlin.', 'Why did Fen leave?', [],null],
 ['If Teo moves to Dublin he will be happy.', 'When will Teo move?', [],null],
 ['Vivi might have a dog.', 'Does Vivi have a dog?', [],null],
 ['Lena does not live in Miami.', 'What did Lena say?', [],null],
 ['Ravi is either a baker or a doctor.', 'What might Ravi do?', [],null],
 ['Alba told Sara that she lived in Lyon.', 'Where does she live?', [],null],
 ['Does Paul play the cello?', 'What is the weather?', [],null],
 ['Tali lives in Paris or Nice.', 'Can you remember everything?', [],null],
 ['Someone said Omar was a chef.', 'What is his job?', [],null],
 ['I wish Lila lived in Rome.', 'Where did Lila live?', [],null],
 ['Malik is thinking about a cat.', 'Who adopted a cat?', [],null],
 ['Hana visits Tokyo in spring.', 'Where does Hana travel?', [],null]
];
export function challenge(){
  const rows=cases.map(([text,prompt,expected,query])=>{
    const proposed=extract(text).proposals.map(r=>[r.subject,r.relation,r.value].join('/'));
    const q=question(prompt),actual=q?q.subject+'/'+q.relation:null;
    const facts=JSON.stringify(proposed)===JSON.stringify(expected),asked=actual===query;
    return {text,prompt,expected,proposed,query,actual,facts,asked,pass:facts&&asked};
  });
  const summary=part=>({total:part.length,exact:part.filter(r=>r.pass).length,
    facts:part.filter(r=>r.facts).length,questions:part.filter(r=>r.asked).length});
  return {supported:summary(rows.slice(0,12)),negative:summary(rows.slice(12)),rows};
}
