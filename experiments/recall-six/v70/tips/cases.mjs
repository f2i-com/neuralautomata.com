// Closed companion study. Each row has a hobby and two possible setbacks.
// Each setback has short word lists for evidence of the problem and of a
// possible technique. These terms go to the scorer only, never the reader.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const items=[
 ['bread making',
  ['My dough grabs my fingers every time I touch it.', 'fingers?|hands?|sticky|stick(?:s|ing)?|grabs?', 'dampen|damp|wet|oil|flour|scraper'],
  ['My loaves stay flat even after an hour in the bowl.', 'flat|rise[sn]?|risen|rising|height|lift', 'yeast|warm(?:er)?|proof(?:ing)?|prove|longer']],
 ['guitar',
  ['The pick keeps slipping out of my fingers.', 'pick|slip(?:s|ping)?|fingers?', 'hold|grip|textured?|rough|tape|thumb'],
  ['The beat speeds up towards the end of the song.', 'beat|speed|pace|timing|tempo|faster', 'metronome|count(?:ing)?|click|slow(?:er|ly)? tempo|tap(?:ping)?']],
 ['photography',
  ['My camera shakes and the pictures look fuzzy.', 'fuzzy|blur(?:ry|red)?|shak(?:e|es|y|ing)|focus', 'tripod|steady|brace|rest|support|timer|faster shutter'],
  ['The midday sun washes out every face.', 'sun(?:light)?|faces?|wash(?:ed|es)?|bright|overexposed', 'shade|shadow|cloudy|overcast|exposure|diffuser|evening|softer light']],
 ['gardening',
  ['Birds dig up the seeds before they sprout.', 'birds?|dig|seeds?|sprout', 'net(?:ting)?|mesh|cover|protect|indoors|tray'],
  ['Water pools on top of the soil in my pots.', 'water|pools?|pots?|soil|soggy', 'drainage|drain|holes?|perlite|grit|less water']],
 ['knitting',
  ['Each row ends up with extra stitches.', 'extra|stitches|rows?|increase', 'count(?:ing)?|markers?|mark|tally|check the ends?'],
  ['My balls of wool keep tangling together.', 'tangl(?:e|ed|es|ing)|wool|balls?|knot(?:s|ted)?', 'bowls?|bags?|separate|apart|container|wind|rewind']],
 ['painting',
  ['The colours go muddy when I mix them.', 'mix(?:ing)?|mud(?:dy)?|colou?rs?', 'clean|rinse|fewer|two|separate|fresh|palette|wash'],
  ['The paper curls as soon as it gets wet.', 'paper|curl(?:s|ing)?|wet|buckl(?:e|es|ing)', 'tape|stretch|heavier|thicker|board|weight|clamp']],
 ['cooking',
  ['My soup tastes much too salty.', 'salt(?:y)?|soup', 'dilute|water|stock|unsalted|broth|more vegetables'],
  ['My onions scorch before they go soft.', 'onions?|scorch(?:ed)?|burn(?:t|ing)?|soft', 'heat|lower|stir(?:ring)?|temperature|cook slowly|flame']],
 ['drawing',
  ['My palm smears the pencil marks.', 'palm|smudg(?:e|es|ed|ing)|smear(?:s|ing)?|pencil', 'sheet|scrap|paper|glove|under|left to right'],
  ['Both eyes in my portraits are at different heights.', 'eye[sd]?|portrait|heights?|uneven', 'line|guidelines?|grid|measure|align|level|mirror']],
 ['baking',
  ['The biscuits spread until they all touch.', 'spread|biscuits?|cookies|touch', 'chill|cool|space|apart|fridge|smaller portions?'],
  ['The middle of my cake stays raw.', 'middle|centre|center|cake|raw|undercooked', 'longer|temperature|skewer|toothpick|oven|heat|tin']],
 ['sewing',
  ['My seam wanders away from a straight line.', 'seams?|wander|straight|line', 'guide|tape|mark|edge|ruler|presser foot'],
  ['I struggle to get the thread through the needle.', 'thread|needle|eye', 'threader|trim|cut|angle|stiffen|wet|light|magnifier']],
 ['origami',
  ['The corners never line up when I fold a square.', 'corners?|square|line up|crooked', 'align|match|edges?|crease|pinch|measure'],
  ['The paper tears on the last few folds.', 'tear(?:s|ing)?|rip(?:s|ping)?|paper', 'stronger|thinner|thicker|larger|bigger|gently|lighter|less pressure']],
 ['writing',
  ['My dialogue sounds stiff when characters argue.', 'dialogue|dialog|stiff|argue|conversation|speech', 'aloud|out loud|listen|speak|say|contractions?|record'],
  ['I lose track of dates as the plot jumps around.', 'dates?|plot|sequence|jumps?|chronology', 'timeline|calendar|list|chart|notes?|order|outline']],
 ['kite flying',
  ['The string turns into a knot in my bag.', 'knot(?:s|ted)?|tangl(?:e|ed)|string|bag', 'wind|wrap|spool|reel|cardboard|winder'],
  ['The kite dives to one side as soon as it rises.', 'dives?|side|rises?|spin(?:s|ning)?|veer(?:s)?', 'tail|balance|bridle|symmetry|adjust']],
 ['bookbinding',
  ['The glue makes my pages wrinkle.', 'glue|pages?|wrinkl(?:e|es|ing)|ripple', 'less|thin|press|weight|dry|paste'],
  ['The sewing holes never line up across the sheets.', 'holes?|align|line up|sheets?', 'template|guide|measure|mark|jig|ruler']],
 ['juggling',
  ['All three balls drift forwards as I throw them.', 'drift|forwards?|travel|chase|ahead', 'wall|back|straight|vertical|upwards?|closer'],
  ['I keep losing the rhythm after a few catches.', 'rhythm|timing|pace|catches', 'count(?:ing)?|metronome|beat|slower throws?|clap|music']],
 ['sand sculpting',
  ['The towers collapse because the sand is powdery.', 'towers?|collapse|powdery|crumbles?|dry', 'wet|water|damp|pack|compact|moist'],
  ['I struggle to carve tiny windows in the walls.', 'carv(?:e|ing)|windows?|walls?', 'tools?|stick|toothpick|straw|spoon|knife|brush|edge']],
 ['magic tricks',
  ['People see the coin hidden in my hand.', 'coin|hand|hidden|see', 'angles?|mirror|camera|palm|distraction|misdirection'],
  ['I forget the words halfway through the routine.', 'words?|forget|routine|lines?|script', 'cues?|cards?|memorise|memorize|rehearse|chunks?|notes?|write']],
 ['stamp carving',
  ['My letters print backwards on the page.', 'letters?|print|backwards?|words?', 'reverse|flip|mirror|trace|transfer'],
  ['My ink pools in the carved grooves.', 'ink|pools?|grooves?|carved', 'less|thin|roller|blot|dab|deeper|wipe']],
 ['flower pressing',
  ['The petals go mouldy as they dry.', 'petals?|mould(?:y)?|mold(?:y)?|dry', 'change the paper|replace|fresh paper|absorbent|air|moisture|ventilation'],
  ['The stems slide out of position in the press.', 'stems?|slide|move|position', 'tape|pin|secure|hold|place|anchor|line up']],
 ['model trains',
  ['The wheels jump off the track on tight bends.', 'wheels?|jump|bends?|curves?|derail(?:s|ing)?', 'wider|radius|straighten|align|slower train|speed'],
  ['My miniature trees look shiny and artificial.', 'trees?|shiny|artificial|leaves', 'matte?|paint|flock(?:ing)?|texture|foliage|moss']],
 ['paper marbling',
  ['The drops of colour sink straight to the bottom.', 'drops?|sink|bottom|float', 'thin|dilute|thicker|size|lighter|surface tension'],
  ['Air bubbles leave white circles in my prints.', 'air|bubbles?|circles?|white', 'angle|lower|smooth|roll|pop|edge']],
 ['postcard swapping',
  ['The corners arrive bent in the post.', 'corners?|bent|bend|damaged?', 'envelope|sleeve|stiff|protect|cardboard|thick(?:er)?'],
  ['I keep sending the same image to the same person.', 'same|image|twice|duplicates?|repeat', 'record|log|list|note|track|spreadsheet|album']],
 ['balloon twisting',
  ['The balloons burst as soon as I start twisting.', 'burst|pop(?:s|ping)?|twist(?:s|ing)?', 'inflate|less air|space|unfilled|softer|pressure|stretch'],
  ['My balloon animals have legs of different lengths.', 'legs?|lengths?|uneven|animals?', 'measure|compare|match|equal|mark|same size|side by side']],
 ['crosswords',
  ['I keep getting stuck on clues with abbreviations.', 'abbreviations?|short forms?|clues?', 'list|dictionary|look up|learn|common|reference|study'],
  ['I smudge the grid when I rub out wrong letters.', 'smudg(?:e|es|ing)|grid|rub|letters?', 'pencil|eraser|lightly|lighter|digital|pen']]
];

const detour=[
 ['By the way, I visited a little seaside town yesterday.', 'How was the trip?'],
 ['The ferry was nearly empty.', 'Did you get a good seat?'],
 ['Right by a window.', 'What could you see?'],
 ['There were two small islands just offshore.', 'That sounds peaceful.'],
 ['We spotted a few seals.', 'Were they near the boat?'],
 ['They were resting on a rock.', 'Nice to see them.'],
 ['I reached the harbour at lunchtime.', 'What did you do there?'],
 ['I met an old classmate at the pier.', 'How was the reunion?'],
 ['It was fun catching up.', 'Where did you go next?'],
 ['We wandered along the beach.', 'Was the weather good?'],
 ['A little windy but sunny.', 'Sounds like a good day out.'],
 ['I got home before dinner.', 'Quite a full day.'],
 ['I might visit again next spring.', 'It sounds worth another visit.']
];

export function cases(){
  const source=readFileSync(new URL('../lessons70.py',import.meta.url),'utf8');
  const scenes=new Set(source.split('_SCENES = """')[1].split('"""')[0].trim().split(/\r?\n/).map(s=>s.split('|')[0]));
  assert.equal(new Set(items.map(x=>x[0])).size,24);
  const cases=[];
  for(const [i,[topic,...issues]] of items.entries()){
    assert.equal(scenes.has(topic),i<12);
    const group='tip-'+String(i+1).padStart(2,'0');
    const exposure=i<12?'named':'other';
    const question=[
      'Back to '+topic+'. Could you give me one tip?',
      'About '+topic+', what could I try?',
      'Going back to '+topic+', can you suggest one practical step?',
      'Returning to '+topic+'. What would you suggest?'
    ][i%4];
    for(const gap of ['near','far']){
      for(const [side,[issue,problem,method]] of issues.entries()){
        const history=[
          ['I just started '+topic+'.','How is it going?'],
          [issue,'I see.'],
          ...(gap==='far'?detour:[])
        ];
        cases.push({group,topic,exposure,gap,side,history,question,
          gold:{issue,problem,method,rival:issues[1-side][1]+'|'+issues[1-side][2]}});
      }
    }
  }
  assert.equal(cases.length,96);
  return cases;
}
