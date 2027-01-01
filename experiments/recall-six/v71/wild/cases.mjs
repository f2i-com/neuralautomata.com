// Hand-written after the reader freeze. No labels or answer alternatives go to the reader.
export const cases=[];
let style;
function row(family,sourceTurn,aliases,rivals,history,question,response='answer'){
  const id=String(cases.length+1).padStart(2,'0');
  cases.push({id,style,family,history,question,sourceTurn,aliases,rivals,response});
}
const title=(...args)=>row('title',...args);
const people=(...args)=>row('people',...args);
const topic=(...args)=>row('topic',...args);
const unknown=(rivals,history,question)=>row('unknown',null,[],rivals,history,question,'abstain');

style='plain';
title(0,['Hearth'],['Haven'],[
  ['My project is called Hearth.', 'How far along is it?'],
  ['The other team is working on Haven.', 'Good to know.']
], 'What is the name of my project?');
title(2,['Bellbird'],['Wren'],[
  ['I named my project Wren.', 'Nice and short.'],
  ['It records birds at the feeder.', 'That sounds fun.'],
  ['I renamed my project Bellbird.', 'Thanks for the update.']
], 'What is my project called now?');
title(1,['Willow'],['Birch'],[
  ['My sister calls her project Birch.', 'What are you making?'],
  ['I am calling my project Willow.', 'What inspired that name?'],
  ['There is an old tree near our house.', 'I can picture that.']
], 'What did I call my project?');
people(0,['Bergen'],['Oslo'],[
  ['Hilda lives in Bergen.', 'Understood.'],
  ['Rolf lives in Oslo.', 'Thanks for telling me.']
], 'Where does Hilda live?');
people(2,['Perth'],['Hobart','Darwin'],[
  ['Mateo lives in Hobart.', 'Got it.'],
  ['Joel lives in Darwin.', 'All right.'],
  ['Correction. Mateo now lives in Perth.', 'Thanks for correcting that.']
], 'Where does Mateo live now?');
people(1,['Lincoln'],['Derby','Bath'],[
  ['Violet lives in Bath.', 'OK.'],
  ['Kit lives in Lincoln.', 'Thanks.'],
  ['Violet moved to Derby.', 'Thanks for the news.']
], 'Where does Kit live?');
topic(0,['sailing'],['crochet'],[
  ['I am learning sailing.', 'How is that going?'],
  ['Slowly but surely.', 'Glad to hear it.'],
  ['Let us switch to crochet.', 'What would you like to know?']
], 'What was our first topic?');
topic(0,['pottery','ceramics'],['baking'],[
  ['I like pottery.', 'What do you enjoy about it?'],
  ['One moment please.', 'Of course.'],
  ['Now I want to talk about baking.', 'What are you making?']
], 'Please ask me a question about the first topic.', 'ask');
topic(1,['gardening'],['cycling','painting'],[
  ['I am learning cycling.', 'How is that going?'],
  ['Let us change the subject to gardening.', 'Where do you garden?'],
  ['Let us switch to painting.', 'What would you like to paint?']
], 'What was the previous topic?');
unknown(['Solstice'],[
  ['I need a name for my project.', 'How about Solstice?'],
  ['I have not chosen one.', 'Take your time.']
], 'What did I name my project?');
unknown(['Bristol'],[
  ['Yasmin lives in Bristol.', 'Thanks.'],
  ['Yasmin has a brother named Elton.', 'I see.']
], 'Where does Elton live?');
unknown(['Mint'],[
  ['I called my project Mint.', 'Thanks for sharing.'],
  ['Forget the name of my project.', 'Understood.']
], 'What is my project called?');

style='casual';
title(2,['Blue Cove'],['Red Reef'],[
  ['I named my project Red Reef.', 'Why that one?'],
  ['It’s a little seaside photo book.', 'Sounds lovely.'],
  ['We’ve settled on Blue Cove instead.', 'Good to know.']
], 'Remind me, what’s my project called now?');
title(0,['Topaz'],['Onyx'],[
  ['I’m calling my project Topaz.', 'How did you pick that?'],
  ['Just liked the sound of it.', 'Fair enough.'],
  ['My flatmate picked Onyx for his.', 'Nice.']
], 'What did I call mine again?');
title(1,['Moth Light'],['Lighthouse'],[
  ['My project is called Lighthouse.', 'Tell me about it.'],
  ['Actually the title on the cover is Moth Light now.', 'Ah, thanks.'],
  ['I still need to print the cover.', 'Sounds like a plan.']
], 'What’s the new title of my project?');
people(2,['Leeds'],['York','Hull'],[
  ['Gina lives in York.', 'All right.'],
  ['Omar lives in Hull.', 'OK.'],
  ['Hang on, I got Gina wrong. She lives in Leeds.', 'Thanks for letting me know.']
], 'Where’s Gina living these days?');
people(0,['Napa'],['Tulsa','Salem'],[
  ['Avi lives in Napa.', 'Got it.'],
  ['Fran’s in Salem.', 'Right.'],
  ['Sorry, Fran lives in Tulsa now.', 'Thanks for clearing that up.']
], 'Where does Avi live again?');
people(3,['Ghent'],['Bruges','Lille'],[
  ['Nina lives in Lille.', 'OK.'],
  ['Ivo lives in Bruges.', 'Thanks.'],
  ['Time for some tea!', 'Enjoy.'],
  ['Back again. Nina moved to Ghent last month.', 'Hope the move went well.']
], 'So where does Nina live now?');
topic(0,['rock climbing','climbing'],['running'],[
  ['I’ve been getting into rock climbing.', 'How long have you been doing it?'],
  ['Brb, phone.', 'No rush.'],
  ['Ok, let’s talk about running instead.', 'How often do you run?']
], 'What were we talking about at the very start?');
topic(1,['knitting'],['yoga','drumming'],[
  ['I’m learning yoga.', 'How are you finding it?'],
  ['Let’s switch to knitting.', 'What are you working on?'],
  ['Hang on, the doorbell.', 'Sure.'],
  ['I’m back. Can we chat about drumming?', 'Do you play in a band?']
], 'What was the topic just before this one?');
topic(0,['sketching','drawing'],['surfing'],[
  ['I like sketching.', 'What do you like to draw?'],
  ['Sorry, just sorting dinner.', 'No worries.'],
  ['Let’s talk about surfing for a bit.', 'What do you like about it?']
], 'Hey, ask me something about that first hobby?', 'ask');
unknown(['Wings','Spark'],[
  ['My friend’s project is called Wings.', 'What about yours?'],
  ['I might go with Spark. Haven’t decided yet.', 'No hurry.']
], 'What name did I pick for my project?');
unknown(['Cork','Dublin'],[
  ['Jo Clarke lives in Cork.', 'OK.'],
  ['Jo Singh lives in Dublin.', 'All right.']
], 'Where does Jo live again?');
unknown(['archery'],[
  ['Hey, got a minute?', 'Of course. Do you enjoy archery?'],
  ['Let’s chat later.', 'Sure.']
], 'Which hobby did I say I liked?');

style='noisy';
title(2,['Moon Yard'],['Star Yard'],[
  ['my project is called Star Yard', 'Cool.'],
  ['logo looks good btw', 'Great.'],
  ['scratch that name, going with Moon Yard', 'Thanks for the update.']
], 'whats my project calld now?');
title(0,['Cedar'],['Cider'],[
  ['Im calling my project Cedar.', 'Nice.'],
  ['my mates one is Cider lol', 'They sound similar.']
], 'can u remind me what I called my project?');
title(2,['Flint'],['Flicker'],[
  ['I called my project Flicker.', 'How is it coming along?'],
  ['not bad!', 'Good to hear.'],
  ['renmaed my project to Flint yesterday', 'Thanks.'],
  ['ok lunch break', 'Enjoy.']
], 'what’s my project called now?');
people(2,['Dover'],['Durham','Exeter'],[
  ['Finn lives in Durham', 'OK.'],
  ['Tess lives in Exeter', 'Thanks.'],
  ['oops Finn lives in Dover, my bad', 'All right.']
], 'wher does Finn live?');
people(1,['Bern'],['Basel','Zurich'],[
  ['Luca lives in Basel.', 'Got it.'],
  ['Sana lives in Bern.', 'Thanks.'],
  ['no wait, Luca moved to Zurich', 'OK.']
], 'where does Sana live pls?');
people(2,['Miami'],['Boston','Austin'],[
  ['Moe lives in Austin', 'I see.'],
  ['Lee lives in Boston', 'OK.'],
  ['correction, Lee lves in Miami now.', 'Thanks for the correction.']
], 'where does Lee live?');
topic(0,['birdwatching','bird watching','birding'],['rowing'],[
  ['im into birdwatching lately', 'Tell me more.'],
  ['hold on, gotta run', 'Sure.'],
  ['back! lets talk about rowing', 'How often do you row?']
], 'what was our frist topic again?');
topic(0,['origami','paper folding'],['hiking'],[
  ['I’m learning origami.', 'What are you folding?'],
  ['sry one sec', 'Of course.'],
  ['lets switch to hiking', 'Where do you like to go?']
], 'ask me smth about the first topic pls', 'ask');
topic(1,['chess'],['sewing','bouldering'],[
  ['I like sewing.', 'Sounds fun.'],
  ['lets talk about chess now', 'Do you play often?'],
  ['brb', 'OK.'],
  ['back. switching to bouldering', 'How long have you been climbing?']
], 'whats the prev topic?');
unknown(['Glow'],[
  ['I named my project Glow.', 'What is it about?'],
  ['nvm, forget my project name pls', 'OK.']
], 'what did i call my project?');
unknown(['Lima','Quito'],[
  ['Asha lives in Lima', 'Right.'],
  ['Rey lives in Quito', 'OK.'],
  ['Toby knows both btw', 'Got it.']
], 'where does Toby live lol?');
unknown(['Echo'],[
  ['need a project name tbh', 'You could try Echo.'],
  ['nah. still thinking', 'Fair.']
], 'whats my project name?');
