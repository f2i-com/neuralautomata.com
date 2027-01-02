'use strict';
// Deterministic generator for 960 diverse, realistic everyday background distractor lessons
// (192 per social action across acknowledge, celebrate, close, empathise, greet).
// Used alongside the 40 target families to populate a realistic 1,000-lesson continual pool.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const OUT = path.join(__dirname, 'distractors.json');

// Deterministic PRNG (Mulberry32, fixed seed 213)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, next) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const norm = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Rich multi-frame everyday sentence banks (12 distinct natural syntactic patterns per action!)
function generateAcknowledge() {
  const list = [];
  const add = (phrase, domain) => list.push({phrase, primary: 'acknowledge', domain});

  // Frame 1: Kitchen / household routines (16)
  for (const [item, place] of [
    ['the olive oil bottle', 'the top pantry shelf'], ['the spare tea towels', 'the bottom kitchen drawer'],
    ['the cast-iron skillet', 'the drying rack by the sink'], ['the wooden chopping board', 'the narrow counter'],
    ['the loose-leaf oolong tin', 'the corner spice rack'], ['the glass measuring jug', 'the upper cupboard'],
    ['the linen table napkins', 'the dining room sideboard'], ['the enamel roasting tray', 'the oven drawer'],
    ['the ceramic salt cellar', 'the ledge beside the stove'], ['the stainless thermos flask', 'the hallway shelf'],
    ['the rolled oats jar', 'the breakfast tray'], ['the coffee bean grinder', 'the wooden trolley'],
    ['the small citrus zester', 'the utensil crock'], ['the brass teapot', 'the glass cabinet'],
    ['the folding colander', 'the pantry hook'], ['the porcelain butter dish', 'the marble sill']
  ]) add(`I keep ${item} on ${place} during the week.`, 'kitchen');

  // Frame 2: Quiet daily habits & commutes (16)
  for (const [route, when] of [
    ['the canal towpath', 'early Tuesday mornings'], ['the shaded beech avenue', 'warm afternoon walks'],
    ['the slower coastal tram', 'rainy winter evenings'], ['the upper footbridge', 'quiet Sunday afternoons'],
    ['the old timber boardwalk', 'crisp autumn mornings'], ['the gravel bridleway', 'clear spring evenings'],
    ['the south meadow lane', 'late Wednesday afternoons'], ['the back alley past the kiln', 'busy weekday mornings'],
    ['the harbour promenade', 'windy Saturday mornings'], ['the riverside cycle lane', 'mild Thursday evenings'],
    ['the orchard footpath', 'bright Monday mornings'], ['the limestone quarry track', 'foggy winter mornings'],
    ['the botanical terrace path', 'quiet Friday lunchtimes'], ['the station underpass', 'wet weekday commutes'],
    ['the hilltop cedar trail', 'cool August evenings'], ['the millstream bridge', 'still early mornings']
  ]) add(`I usually take ${route} on ${when}.`, 'commute');

  // Frame 3: Reading & study notes (16)
  for (const [material, habit] of [
    ['botanical field guides', 'pencil margin notes'], ['maritime history essays', 'folded paper bookmarks'],
    ['old architectural plans', 'a brass ruler'], ['local geology pamphlets', 'coloured index tabs'],
    ['short translated poems', 'a pocket notebook'], ['folk music transcriptions', 'soft graphite pencils'],
    ['astronomy star charts', 'a dim red torch'], ['textile weaving manuals', 'numbered sample cards'],
    ['ornithology handbooks', 'tiny dated sketches'], ['woodworking joinery guides', 'squared graph paper'],
    ['regional cookery books', 'handwritten recipe slips'], ['vintage rail timetables', 'a magnifying glass'],
    ['coastal weather logs', 'neat tabular columns'], ['ceramic glaze notebooks', 'firing temperature charts'],
    ['bookbinding instructions', 'linen thread swatches'], ['beekeeping almanacs', 'seasonal checklists']
  ]) add(`When I read ${material}, I always keep ${habit} nearby.`, 'reading');

  // Frame 4: Weather & seasonal observations (16)
  for (const [sign, spot] of [
    ['the first frost', 'the greenhouse roof'], ['thick sea mist', 'the lower harbour wall'],
    ['warm afternoon sun', 'the west brickwork'], ['steady drizzle', 'the slate courtyard'],
    ['gusty north wind', 'the attic skylights'], ['pale winter light', 'the oak floorboards'],
    ['bright morning dew', 'the clover lawn'], ['soft evening haze', 'the distant ridge'],
    ['heavy autumn rain', 'the copper guttering'], ['dry summer breeze', 'the veranda blinds'],
    ['low golden sunlight', 'the kitchen tiles'], ['cool river fog', 'the stone archway'],
    ['crisp night air', 'the balcony railing'], ['gentle spring showers', 'the gravel drive'],
    ['silver cloud cover', 'the bay window'], ['warm westerly gusts', 'the clothesline posts']
  ]) add(`Notice how ${sign} settles across ${spot} around dusk.`, 'weather');

  // Frame 5: Errands & weekly schedules (16)
  for (const [errand, day] of [
    ['sharpening the garden shears', 'the first Saturday of the month'],
    ['sorting the recycling crates', 'Wednesday night before supper'],
    ['watering the indoor ferns', 'every second Sunday morning'],
    ['airing the wool rugs', 'dry Friday afternoons'],
    ['oiling the bicycle chain', 'every other Thursday evening'],
    ['restocking the pantry jars', 'Monday mornings after breakfast'],
    ['sweeping the porch steps', 'Saturday mornings before noon'],
    ['descaling the espresso wand', 'the last Sunday of the month'],
    ['checking the tyre pressure', 'Tuesday evenings in the shed'],
    ['turning the compost heap', 'alternate Saturday afternoons'],
    ['washing the canvas aprons', 'Thursday mornings before work'],
    ['trimming the rosemary hedge', 'warm spring afternoons'],
    ['filing the utility receipts', 'the final Friday each month'],
    ['polishing the walking boots', 'Sunday nights by the door'],
    ['winding the hallway clock', 'every Monday at breakfast'],
    ['repacking the daypack', 'Wednesday afternoons before club']
  ]) add(`I set aside time for ${errand} on ${day}.`, 'errands');

  // Frame 6: Personal preferences without drama (16)
  for (const [pref, detail] of [
    ['steeped jasmine pearls', 'a plain clay mug'], ['toasted rye bread', 'unsalted farmhouse butter'],
    ['unruled cream stationery', 'a fine nib pen'], ['unscented castile soap', 'cold tap water'],
    ['coarse sea salt flakes', 'roasted root vegetables'], ['heavy cotton canvas bags', 'weekly market trips'],
    ['matte mineral paint', 'narrow hallway walls'], ['quiet acoustic folk playlists', 'rainy afternoon chores'],
    ['firm buckwheat pillows', 'spare guest beds'], ['soft warm desk lamps', 'late evening reading'],
    ['wide wooden coat hangers', 'heavy winter wool coats'], ['unbleached linen curtains', 'south-facing bedrooms'],
    ['mild smoked paprika', 'simmered lentil stews'], ['thin merino wool socks', 'long hill walks'],
    ['plain glass storage jars', 'dried pantry beans'], ['small terracotta pots', 'kitchen windowsill herbs']
  ]) add(`My routine choice is ${pref} paired with ${detail}.`, 'preferences');

  // Frame 7: Neighbourhood & town facts (16)
  for (const [place, note] of [
    ['The corner hardware shop', 'closes half an hour early on Wednesdays'],
    ['The municipal swimming pool', 'reserves two lanes for slow laps at noon'],
    ['The neighbourhood cobbler', 'keeps a bell on the counter for deliveries'],
    ['The little ferry kiosk', 'switches to its autumn timetable in October'],
    ['The community tool shed', 'lends out ladders every Saturday morning'],
    ['The station newsagent', 'sets aside weekend puzzles for regulars'],
    ['The botanical conservatory', 'mists the fern gallery at four o clock'],
    ['The riverside boathouse', 'hoists a blue pennant when tides are calm'],
    ['The village bakery', 'pulls rye loaves from the brick oven at seven'],
    ['The clocktower courtyard', 'hosts a quiet stamp swap on Sundays'],
    ['The public reading room', 'keeps local maps in the flat oak drawers'],
    ['The allotment gate', 'needs a firm lift before the latch clicks shut'],
    ['The hilltop weather vane', 'creaks whenever the breeze turns easterly'],
    ['The old stone viaduct', 'echoes faintly when evening freight passes'],
    ['The canal lock keeper', 'posts maintenance dates on the timber board'],
    ['The street market flower stall', 'packs away its buckets by half past three']
  ]) add(`${place} ${note}.`, 'town');

  // Frame 8: Craft & hobby setups (16)
  for (const [tool, task] of [
    ['a narrow chisel', 'cleaning dovetail corners'], ['beeswax thread conditioner', 'hand-stitching book spines'],
    ['a weighted brass plumb', 'hanging framed prints straight'], ['damp cotton rags', 'smoothing stoneware rims'],
    ['fine garnet sandpaper', 'finishing beechwood spoons'], ['a spare bobbin case', 'switching linen colours'],
    ['an angled palette knife', 'mixing thick ochre pigment'], ['small cedar offcuts', 'testing wood stain shades'],
    ['a cork-backed steel rule', 'trimming heavy watercolour sheets'], ['sharp embroidery scissors', 'snipping loose warp threads'],
    ['a folded felt mat', 'protecting carved lino blocks'], ['clear archival tape', 'hinging old postcard prints'],
    ['a wide hake brush', 'wetting cold-press paper evenly'], ['a bone creasing folder', 'scoring crisp card folds'],
    ['thin copper wire', 'training bonsai branches gently'], ['a small ceramic dish', 'holding spare sewing pins']
  ]) add(`For ${task}, I keep ${tool} right beside my workbench.`, 'crafts');

  // Frame 9: Garden & plant care (16)
  for (const [plant, note] of [
    ['The potted fig tree', 'moves back onto the sheltered porch in November'],
    ['The climbing sweet peas', 'need fresh twine along the bamboo canes'],
    ['The culinary sage bush', 'grows thicker near the warm south brick wall'],
    ['The winter garlic bulbs', 'go into the raised bed before late October'],
    ['The trailing ivy cuttings', 'root reliably in a jar of rainwater'],
    ['The dwarf apple tree', 'gets a light mulch of leaf mould each spring'],
    ['The French lavender border', 'draws bumblebees all through July'],
    ['The kitchen basil tray', 'prefers bright morning light over midday glare'],
    ['The rhubarb crown', 'sleeps quietly beneath straw until March'],
    ['The windowsill jade plant', 'only wants a splash of water once a fortnight'],
    ['The runner bean wigwam', 'stands firmer when anchored with hazel stakes'],
    ['The thyme patches', 'fill the gaps between the flagstones naturally'],
    ['The potted bay laurel', 'turns slowly each week so it grows upright'],
    ['The autumn crocus bulbs', 'appear overnight along the mossy lawn edge'],
    ['The mint tub', 'stays separate so its runners never crowd the chives'],
    ['The lemon verbena', 'drops its leaves cleanly once nights turn chilly']
  ]) add(`${plant} ${note}.`, 'gardening');

  // Frame 10: Music & audio habits (16)
  for (const [detail, when] of [
    ['tune the nylon strings', 'before starting evening scales'],
    ['dust the turntable needle', 'before playing an old vinyl record'],
    ['set the wooden metronome to seventy', 'for slow sight-reading practice'],
    ['warm up with long sustained notes', 'at the start of brass rehearsal'],
    ['wipe down the maple fingerboard', 'right after putting the bow away'],
    ['keep spare cork grease', 'inside the velvet clarinet case'],
    ['number the choir sheet bars', 'whenever a new score arrives'],
    ['listen to chamber trios', 'while folding laundry on Sundays'],
    ['mark breath pauses in pencil', 'across every flute study page'],
    ['rest the acoustic body upright', 'away from the hallway radiator'],
    ['swap the worn felt dampers', 'before the winter concert season'],
    ['coil the braided headphone cable', 'loosely inside the desk drawer'],
    ['check the reed tip under lamplight', 'before packing for band night'],
    ['practice left-hand arpeggios quietly', 'on weekday evenings after eight'],
    ['store loose vinyl sleeves vertically', 'on the lower birch bookcase'],
    ['label each cassette spine neatly', 'after recording folk radio sessions']
  ]) add(`I always remember to ${detail} ${when}.`, 'music');

  // Frame 11: Packing & travel habits (16)
  for (const [item, why] of [
    ['a spare pair of dry laces', 'in case trails turn muddy'],
    ['a folded nylon tote', 'for unexpected farmers market produce'],
    ['a compact folding umbrella', 'whenever coastal clouds look grey'],
    ['two laminated route cards', 'for areas with patchy reception'],
    ['a small tin of hand balm', 'during brisk mountain train rides'],
    ['an extra woollen beanie', 'for breezy evening ferry crossings'],
    ['a slim stainless pocket spoon', 'for picnic lunches along the ridge'],
    ['a lightweight headlamp', 'when dusk arrives earlier in autumn'],
    ['a sealed bag of roasted almonds', 'for long cross-country coach trips'],
    ['a printed museum floor plan', 'when visiting unfamiliar galleries'],
    ['a cork travel coaster', 'for wobbly café tables outdoors'],
    ['a microfibre lens cloth', 'for sea spray along the cliff walk'],
    ['a flat zip pouch for coins', 'before boarding local rural buses'],
    ['a roll of cloth bandage tape', 'inside the side pocket of my pack'],
    ['a tiny brass luggage padlock', 'when leaving bags at station lockers'],
    ['a folded cotton bandana', 'for dusty summer cycling paths']
  ]) add(`I tuck ${item} into my bag ${why}.`, 'travel');

  // Frame 12: Pets & wildlife observations (16)
  for (const [animal, habit] of [
    ['The ginger tabby next door', 'naps along the warm slate shed roof every noon'],
    ['Our older spaniel', 'waits patiently by the radiator until her paws dry'],
    ['A pair of garden robins', 'perches on the wooden spade handle after digging'],
    ['The pond goldfish', 'gather near the lily pads whenever footsteps approach'],
    ['Our grey parrot', 'mimics the microwave chime right before teatime'],
    ['The hedgerow hedgehog', 'crosses the back patio quietly after ten o clock'],
    ['Our speckled hens', 'scratch through the fallen apple leaves each morning'],
    ['A red squirrel', 'buries hazelnuts beside the mossy stone wall'],
    ['The neighbour beagle', 'trots past our front hedge at half past seven'],
    ['Our quiet tortoise', 'basks in the square of sun by the patio glass'],
    ['Swallows under the eaves', 'circle the orchard dusk after dusk in June'],
    ['The blackbird by the gate', 'sings from the chimney pot after rainstorms'],
    ['Our rescue lurcher', 'curls tightly onto the woven wool blanket by dusk'],
    ['Two moorhens on the canal', 'weave reeds between the old mooring posts'],
    ['The barn owl near the meadow', 'glides silently above the dry grass fence'],
    ['Our striped kitten', 'chases dust motes across the hallway rug at noon']
  ]) add(`${animal} ${habit}.`, 'pets');

  return list;
}

function generateCelebrate() {
  const list = [];
  const add = (phrase, domain) => list.push({phrase, primary: 'celebrate', domain});

  // Frame 1: Baking & cooking wins (16)
  for (const [dish, detail] of [
    ['My country sourdough loaf', 'rose with a crackling golden crust'],
    ['The cardamom braided buns', 'came out soft and fragrant on the first bake'],
    ['My homemade apricot jam', 'set cleanly at the exact wrinkle point'],
    ['The flaky apple galette', 'held its crisp pastry edge all the way round'],
    ['Our slow-simmered mushroom broth', 'turned out rich and velvety for dinner'],
    ['My pan-seared trout', 'lifted off the skillet with crisp unbroken skin'],
    ['The lemon drizzle sponge', 'baked tall and tender without sinking'],
    ['My pickled red onions', 'turned bright ruby with the right crunch'],
    ['The hand-rolled gnocchi', 'floated up light as pillows in minutes'],
    ['My dark rye flatbreads', 'blistered evenly on the hot baking stone'],
    ['The rosemary focaccia', 'baked airy with crisp olive-oil dimples'],
    ['My spun plum sorbet', 'froze silky smooth with zero ice crystals'],
    ['The crispy chickpea fritters', 'stayed golden all through supper'],
    ['My spiced pear chutney', 'balanced sweet and sharp right on the spoon'],
    ['The custard tarts', 'caramelised evenly across every pastry shell'],
    ['My homemade oat crackers', 'snapped cleanly straight off the cooling tray']
  ]) add(`${dish} ${detail}!`, 'cooking');

  // Frame 2: Gardening & growing wins (16)
  for (const [plant, result] of [
    ['my heirloom tomato vines', 'gave us a full basket of ripe fruit'],
    ['the grafted pear sapling', 'blossomed for the very first spring'],
    ['my indoor orchid spike', 'opened six crisp white blooms overnight'],
    ['the raised carrot bed', 'yielded straight sweet roots with no splits'],
    ['my propagated rosemary slips', 'sprouted healthy white roots in water'],
    ['the climbing jasmine arch', 'perfumed the entire courtyard this evening'],
    ['my balcony strawberry troughs', 'ripened a whole bowl for breakfast'],
    ['the purple sprouting broccoli', 'survived the hard frost and thrived'],
    ['my wildflower meadow strip', 'burst into blue cornflowers and poppies'],
    ['the compost bin batch', 'matured into dark crumbly soil right on time'],
    ['my windowsill chilli plant', 'ripened twelve bright scarlet pods'],
    ['the restored old rose bush', 'covered the trellis in fragrant petals'],
    ['my sprouting avocado stone', 'unfurled three sturdy emerald leaves'],
    ['the autumn pumpkin patch', 'cured four heavy golden squashes'],
    ['my alpine rockery', 'bloomed all along the limestone steps'],
    ['the shaded fern corner', 'filled out lush and green all season']
  ]) add(`Wonderful news from the garden: ${plant} ${result}!`, 'gardening');

  // Frame 3: Crafts, DIY & repairs (16)
  for (const [item, result] of [
    ['the wobbly oak dining chair', 'stands rock solid after regluing the mortise'],
    ['my hand-stitched leather satchel', 'closed neatly on every brass buckle'],
    ['the vintage pendulum clock', 'kept accurate time for a full week after oiling'],
    ['my hand-knitted fisherman sweater', 'fits both shoulders cleanly after blocking'],
    ['the stoneware tea bowl', 'emerged from the kiln with a flawless celadon glaze'],
    ['my carved birch serving spoon', 'sanded smooth as river stone'],
    ['the restored bamboo fly rod', 'flexed smoothly on its maiden cast'],
    ['my stained-glass transom panel', 'caught the afternoon light without a gap'],
    ['the sticking cedar garden gate', 'swings freely on its reset hinges'],
    ['my linocut botanical print', 'pulled sharp and crisp across all ten proofs'],
    ['the old brass desk lamp', 'lit up cleanly once I replaced the braided cord'],
    ['my woven wool floor runner', 'came off the loom with dead-straight selvedges'],
    ['the leaking kitchen tap', 'stopped dripping completely after the new washer'],
    ['my rebound hardcover atlas', 'opens completely flat on the study table'],
    ['the handmade dovetail keepsake box', 'slid shut with a snug whisper fit'],
    ['my painted hallway wainscot', 'dried with a glassy satin finish']
  ]) add(`I finally finished the project and ${item} ${result}!`, 'crafts');

  // Frame 4: Fitness, cycling & outdoor milestones (16)
  for (const [feat, where] of [
    ['cycled the full coastal ridge', 'without dismounting on the steep climb'],
    ['swam forty steady lengths', 'at the open-air lido before breakfast'],
    ['hiked to the summit cairn', 'in clear blue skies ahead of schedule'],
    ['paddled the whole estuary circuit', 'against the brisk afternoon tide'],
    ['jogged the entire perimeter loop', 'at a relaxed unbroken pace'],
    ['completed the granite boulder problem', 'that stumped me all winter'],
    ['skated three clean laps', 'on the frozen pond without a wobble'],
    ['rowed the single scull two miles', 'with crisp balanced strokes'],
    ['walked the old pilgrim footpath', 'from village church to hilltop beacon'],
    ['climbed the limestone buttress', 'cleanly on my very first lead'],
    ['finished the cross-country trail', 'feeling strong right to the gate'],
    ['cycled forty kilometres before lunch', 'through rolling chalk lanes'],
    ['held the handstand balance', 'steadily for a full twenty seconds'],
    ['completed the forest orienteering course', 'hitting every control post'],
    ['crossed the suspension footbridge', 'after overcoming my height nerves'],
    ['sailed the dinghy round the buoy', 'tacking smoothly in fresh breeze']
  ]) add(`I actually ${feat} ${where}!`, 'outdoors');

  // Frame 5: Music & performing wins (16)
  for (const [feat, piece] of [
    ['nailed the tricky cello shifting passage', 'during tonight ensemble rehearsal'],
    ['played the whole baroque fugue from memory', 'without a single stumble'],
    ['hit the high soprano entrance cleanly', 'at the community hall concert'],
    ['mastered the syncopated banjo roll', 'at full tempo this afternoon'],
    ['sang the harmony verse steadily', 'at our neighbourhood folk circle'],
    ['recorded a crisp acoustic mandolin take', 'on the very first pass'],
    ['sight-read the entire clarinet duet', 'without losing the beat once'],
    ['held the clean trumpet tone', 'through the whole closing fanfare'],
    ['arranged the traditional fiddle reel', 'and the band loved playing it'],
    ['tuned the hammered dulcimer by ear', 'and every chord rang pure'],
    ['performed the jazz brush solo', 'to warm applause in the courtyard'],
    ['got the harp arpeggios flowing smoothly', 'after weeks of slow drills'],
    ['finished composing my short waltz', 'for accordion and violin'],
    ['passed my grade five oboe exam', 'with glowing remarks from the panel'],
    ['nailed the classical guitar tremolo', 'evenly from bar one to the coda'],
    ['led the brass quintet warm-up', 'and every section locked right in']
  ]) add(`I ${feat} ${piece}!`, 'music');

  // Frame 6: Learning, exams & work milestones (16)
  for (const [win, detail] of [
    ['passed my coastal skipper theory exam', 'with top marks on navigation'],
    ['landed the library archive fellowship', 'starting this September'],
    ['got my watercolours accepted', 'for the autumn civic exhibition'],
    ['published my local history article', 'in the county heritage journal'],
    ['earned my botanical illustration certificate', 'after a full year of study'],
    ['completed the conversational Welsh module', 'and held a ten-minute chat'],
    ['won the grant for our community orchard', 'to plant thirty heritage trees'],
    ['passed the carpentry safety assessment', 'on my first attempt today'],
    ['sold three hand-thrown mugs', 'at my very first craft market'],
    ['finished transcribing the parish ledger', 'two weeks ahead of deadline'],
    ['got promoted to lead archivist', 'at the maritime museum'],
    ['cleared my driving hill-start test', 'with zero minor faults'],
    ['won the neighbourhood chess ladder', 'after a tense endgame'],
    ['completed my bee-health inspection badge', 'with flying colours'],
    ['had my short radio essay selected', 'for Sunday evening broadcast'],
    ['qualified as a volunteer trail guide', 'for the national parkland']
  ]) add(`Big milestone today: I ${win} ${detail}!`, 'achievements');

  // Frame 7: Found & recovered items (16)
  for (const [item, where] of [
    ['my grandmother silver thimble', 'tucked inside the velvet button box'],
    ['the missing brass compass', 'under the map drawer liner'],
    ['my favourite tortoiseshell comb', 'in the lining of my winter coat'],
    ['the lost ceramic brooch', 'resting safely between the sofa cushions'],
    ['my grandfather fountain pen', 'inside the cedar desk cubby'],
    ['the missing jigsaw edge piece', 'right beneath the armchair foot'],
    ['my brass library locker key', 'clipped to my old canvas backpack'],
    ['the folded train railcard', 'slipped behind the hallway mirror'],
    ['my hand-carved wooden bookmark', 'still inside the library biography'],
    ['the spare greenhouse padlock key', 'hanging on the shed nail'],
    ['my missing silver cufflink', 'at the bottom of the laundry basket'],
    ['the faded family postcard', 'pressed neatly inside the cookbook'],
    ['my favourite woollen mitten', 'turned in at the corner bakery'],
    ['the missing chess knight', 'rolled behind the bookcase plinth'],
    ['my prescription reading glasses', 'perched on the veranda shelf'],
    ['the lost enamel lapel pin', 'caught safely in my scarf fringe']
  ]) add(`Such a relief: I tracked down ${item} ${where}!`, 'found');

  // Frame 8: Social & family good news (16)
  for (const [who, news] of [
    ['My younger brother', 'just moved into his sunlit new flat by the park'],
    ['Our old friend Harriet', 'signed the lease for her corner bookshop'],
    ['My cousin Callum', 'graduated with honours in marine ecology'],
    ['Our elderly neighbour Arthur', 'walked around the block unaided today'],
    ['My niece Poppy', 'rode her two-wheeler down the lane without stabilisers'],
    ['Our choir director Elena', 'received the town arts medal this evening'],
    ['My sister Clara', 'adopted the sweetest three-legged greyhound'],
    ['Our baker friend Tomasz', 'won gold for his seeded rye loaf'],
    ['My uncle Malcolm', 'retired happily after forty years at the harbour'],
    ['Our colleague Priya', 'got the keys to her cottage with a walled garden'],
    ['My nephew Jude', 'scored his very first goal for the village juniors'],
    ['Our friend Mateo', 'opened his bicycle repair workshop on High Street'],
    ['My aunt Beatrice', 'celebrated her eightieth birthday surrounded by family'],
    ['Our neighbour Lin', 'passed her citizenship ceremony this morning'],
    ['My old classmate Ronan', 'had his debut picture book printed in hardback'],
    ['Our friend Camille', 'secured funding for the youth rowing boathouse']
  ]) add(`Such happy news: ${who} ${news}!`, 'family');

  // Frame 9: Pets & animals thriving (16)
  for (const [pet, win] of [
    ['Our shy rescue terrier', 'trotted right up to greet a stranger happily'],
    ['The injured garden hedgehog', 'recovered fully and wandered back into the dusk'],
    ['Our young border collie', 'mastered the whistle recall across the whole field'],
    ['The elderly tabby cat', 'got an all-clear report from the vet clinic'],
    ['Our backyard blue tits', 'fledged five healthy chicks from the oak nestbox'],
    ['The adopted senior hound', 'learned to settle peacefully on her new bed'],
    ['Our beehive colony', 'came through the wet winter strong and bustling'],
    ['The tiny stray kitten', 'found a loving permanent home down the road'],
    ['Our stubborn pony', 'stepped calmly onto the horsebox without hesitation'],
    ['The pond tadpoles', 'grew legs and hopped safely into the damp ferns'],
    ['Our nervous parrot', 'stepped right onto my forearm for a sunflower seed'],
    ['The rescued racing greyhound', 'zoomed joyfully around the enclosed meadow'],
    ['Our backyard bantam hen', 'laid her very first speckled cream egg'],
    ['The blind spaniel', 'learned the entire layout of our new garden path'],
    ['Our goldfinch feeder', 'attracted a flock of twelve bright birds this morning'],
    ['The neighbour puppy', 'graduated top of her Saturday obedience group']
  ]) add(`Made my whole day: ${pet} ${win}!`, 'pets');

  // Frame 10: Great bargains & lucky finds (16)
  for (const [find, place] of [
    ['a first-edition bird atlas', 'at the parish hall jumble sale'],
    ['an unused cast-iron Dutch oven', 'on the charity shop back shelf'],
    ['a solid walnut writing slope', 'at the Sunday flea market'],
    ['two front-row chamber concert seats', 'released right before doors opened'],
    ['a box of vintage linen postcards', 'at the harbour antique stall'],
    ['an intact enamel bread bin', 'at the village car boot sale'],
    ['a hand-turned beechwood yarn bowl', 'from a retiring local turner'],
    ['a mint secondhand touring saddle', 'at the community bike co-op'],
    ['four matching stoneware soup bowls', 'at the estate clearance table'],
    ['a brass marine barometer', 'in working order at the auction barn'],
    ['a bundle of uncut Harris tweed', 'at the haberdashery closing sale'],
    ['an antique copper watering can', 'with its original fine rose'],
    ['a complete set of wooden carving gouges', 'neatly rolled in canvas'],
    ['two sleeper berths on the highland train', 'just before they sold out'],
    ['a spotless porcelain tea service', 'packed in its original hamper'],
    ['a folding beech easel', 'at half price in the artists cooperative']
  ]) add(`What a stroke of luck: I picked up ${find} ${place}!`, 'finds');

  // Frame 11: Community & shared wins (16)
  for (const [group, win] of [
    ['Our street litter-pick crew', 'cleared twenty bags along the river bank'],
    ['The village repair cafe', 'saved fourteen appliances from landfill today'],
    ['Our allotment association', 'finished building the rainwater cistern ahead of summer'],
    ['The local seed swap', 'shared over two hundred heritage packets'],
    ['Our winter coat drive', 'collected twice as many parkas as last year'],
    ['The footpath volunteer team', 'rebuilt the mossy stone stile by noon'],
    ['Our community choir', 'raised a record sum for the coastal lifeboat'],
    ['The school garden club', 'harvested its first crate of golden potatoes'],
    ['Our neighbourhood book box', 'filled up with fresh novels overnight'],
    ['The canal clean-up volunteers', 'restored the old brick towpath steps'],
    ['Our craft circle', 'knitted forty warm blankets for the shelter'],
    ['The birdwatch survey group', 'counted three rare kingfishers along the weir'],
    ['Our tool library', 'reached two hundred active neighbourhood members'],
    ['The local cycling campaign', 'won approval for sheltered station bike racks'],
    ['Our weekend bake sale', 'sold every tray inside ninety minutes'],
    ['The historic lighthouse trust', 'finished repainting the lantern gallery']
  ]) add(`Proud of everyone: ${group} ${win}!`, 'community');

  // Frame 12: Weather & travel delights (16)
  for (const [moment, detail] of [
    ['The fog lifted right at the mountain pass', 'revealing snow-dusted peaks'],
    ['Our coastal ferry crossed glassy water', 'alongside a pod of dolphins'],
    ['We caught the sunset from the cliffs', 'with amber light over the bay'],
    ['The northern lights flickered green', 'right above our quiet village lane'],
    ['Fresh powder snow fell overnight', 'blanketing the pines in silence'],
    ['A double rainbow arched over the harbour', 'just as the shower cleared'],
    ['The night sky stayed crystal clear', 'for the whole meteor shower'],
    ['Our sleeper train glided into the valley', 'right at golden sunrise'],
    ['Warm spring sunshine broke through', 'just in time for the orchard picnic'],
    ['The meadow fireflies lit up at twilight', 'all along the willow stream'],
    ['A brisk tailwind carried our bikes home', 'across the entire fenland flat'],
    ['The autumn maples turned crimson', 'along every mile of the gorge trail'],
    ['Calm low tide uncovered the sea caves', 'for our whole afternoon walk'],
    ['The morning mist burned off swiftly', 'leaving crisp sunlit moorland'],
    ['We spotted a golden eagle soaring', 'above the sunlit heather ridge'],
    ['Soft rain cooled the parched garden', 'after three scorching weeks']
  ]) add(`${moment}, ${detail}!`, 'nature');

  return list;
}

function generateEmpathise() {
  const list = [];
  const add = (phrase, domain) => list.push({phrase, primary: 'empathise', domain});

  // Frame 1: Household mishaps & breakages (16)
  for (const [mishap, detail] of [
    ['the handle snapped off my favourite ceramic mug', 'right onto the flagstones'],
    ['the kitchen sink trap sprang a slow leak', 'soaking the cabinet shelf'],
    ['my hand-thrown fruit bowl slipped from soapy hands', 'and shattered cleanly'],
    ['the living room radiator valve jammed shut', 'on the coldest evening this week'],
    ['a gust slammed the casement window', 'cracking the corner pane'],
    ['the washing machine stopped mid-spin', 'leaving everything drenched'],
    ['red beetroot juice splashed across', 'my freshly ironed linen shirt'],
    ['the curtain rail pulled clean out', 'of the soft plaster wall'],
    ['the freezer door stayed slightly ajar overnight', 'thawing all the berries'],
    ['my porcelain teapot lid chipped badly', 'against the tap spout'],
    ['the bathroom extractor fan started rattling', 'loudly all through the night'],
    ['a jar of honey toppled from the pantry', 'leaving a sticky mess everywhere'],
    ['the hallway floorboards swelled after damp', 'making the study door stick'],
    ['the toaster lever refused to stay down', 'right when breakfast was rushed'],
    ['the old wool blanket shrank two sizes', 'in the wrong wash cycle'],
    ['the cellar lightbulb popped and tripped', 'the downstairs fuse switch']
  ]) add(`What a frustrating morning: ${mishap} ${detail}.`, 'household');

  // Frame 2: Commute & transit setbacks (16)
  for (const [setback, detail] of [
    ['my commuter bus broke down halfway up the hill', 'in pouring rain'],
    ['the harbour footbridge closed for urgent repairs', 'adding forty minutes to my walk'],
    ['a punctured rear inner tube left me pushing', 'three miles home in the dark'],
    ['the regional rail signal fault stalled our carriage', 'outside the tunnel for an hour'],
    ['thick coastal fog cancelled the afternoon boat', 'stranding us at the jetty'],
    ['my station locker swallowed the coin', 'and refused to release my satchel'],
    ['a fallen oak branch blocked the country lane', 'on my way back from town'],
    ['the tram ticket machine rejected every card', 'while the doors slid shut'],
    ['hailstones battered my face along the towpath', 'two miles from any shelter'],
    ['the detour signage sent commuters in circles', 'around the ring road'],
    ['mud splashed straight over my clean trousers', 'from a passing lorry'],
    ['the night coach heater gave out completely', 'across the chilly moor'],
    ['my folding umbrella inverted in the gale', 'leaving me soaked to the collar'],
    ['the ferry ramp jammed right before unloading', 'keeping everyone waiting on deck'],
    ['black ice made the steep footpath treacherous', 'all the way to the station'],
    ['the last village minibus drove past full', 'forcing a long cold walk']
  ]) add(`Rough trip today: ${setback} ${detail}.`, 'transit');

  // Frame 3: Kitchen & baking disappointments (16)
  for (const [flop, detail] of [
    ['my rye loaf stayed dense as a brick', 'after six hours of proving'],
    ['the caramel sauce seized into hard lumps', 'seconds before pouring'],
    ['the bottom crust of my savoury tart', 'turned completely soggy in the tin'],
    ['I mistook salt for caster sugar', 'and ruined the entire batch of scones'],
    ['the simmered lentil soup scorched deeply', 'across the base of the pot'],
    ['my meringues wept sticky beads overnight', 'in the humid kitchen'],
    ['the homemade mayonnaise split completely', 'right at the final spoonful'],
    ['the roasted chestnuts turned rock hard', 'because the oven ran too hot'],
    ['my delicate sponge cake collapsed flat', 'the moment the oven clicked off'],
    ['the fresh sourdough starter grew mould', 'after I forgot to feed it'],
    ['my spiced plum crumble boiled over', 'smoking out the whole kitchen'],
    ['the hand-cut pasta clumped into a single lump', 'in the pot'],
    ['the vinaigrette bottle slipped from my grip', 'and smashed beside the table'],
    ['my slow-cooked stew dried out badly', 'when the lid sat crooked'],
    ['the delicate custard curdled into grains', 'right before serving guests'],
    ['the yeast dough never rose a millimetre', 'because the packet was stale']
  ]) add(`I am so deflated: ${flop} ${detail}.`, 'cooking');

  // Frame 4: Garden & outdoor setbacks (16)
  for (const [loss, detail] of [
    ['late May frost blackened every tender runner bean', 'overnight'],
    ['hungry slugs chewed all my young lettuce seedlings', 'down to the stalks'],
    ['high winds snapped the staked sunflower stems', 'just before flowering'],
    ['blight wiped out the outdoor tomato bed', 'in forty-eight damp hours'],
    ['pigeons stripped the young brassica leaves', 'through a tear in the netting'],
    ['the greenhouse glass cracked under heavy hail', 'during Tuesday storm'],
    ['squirrels dug up every single tulip bulb', 'I planted last weekend'],
    ['mildew spread across the courgette leaves', 'after a week of muggy mist'],
    ['the wooden trellis rotted at ground level', 'and toppled the climbing rose'],
    ['my potted rosemary dried out completely', 'during the unexpected heatwave'],
    ['vine weevils weakened my prized patio ferns', 'below the compost line'],
    ['the rainwater butt split down its seam', 'in the January freeze'],
    ['deer browsed the newly planted apple shoots', 'clear down to bare bark'],
    ['ants undermined the flagstone patio edge', 'scattering sand everywhere'],
    ['my favourite terracotta planter cracked clean in half', 'from frost heave'],
    ['weeds overran the vegetable patch', 'while I was away with a cold']
  ]) add(`Heartbreaking sight outside: ${loss} ${detail}.`, 'gardening');

  // Frame 5: Fatigue, aches & minor illness (16)
  for (const [ache, detail] of [
    ['a stubborn head cold kept me awake', 'coughing until four in the morning'],
    ['I tweaked my lower back lifting', 'a damp sack of potting compost'],
    ['a dull tension headache has hovered behind my eyes', 'since lunchtime'],
    ['my knees feel stiff and sore', 'after descending that rocky scree slope'],
    ['restless insomnia left me staring at the ceiling', 'all night long'],
    ['a painful blister rubbed raw on my heel', 'halfway through the moor walk'],
    ['my shoulders are knotted tight', 'from hunching over repairs all afternoon'],
    ['seasonal hay fever has left my eyes stinging', 'and watery all morning'],
    ['I jammed my thumb closing the heavy shed door', 'and it is throbbing'],
    ['a scratchy sore throat forced me to sit out', 'from choir practice tonight'],
    ['my left ankle rolled slightly on wet cobbles', 'and aches when I stand'],
    ['my hands feel chapped and stinging', 'after working in freezing drizzle'],
    ['a heavy afternoon slump drained every ounce', 'of energy I had left'],
    ['my wrists feel cramped and tired', 'after hours of pruning thick branches'],
    ['a bad bout of earache spoiled', 'my entire quiet Sunday afternoon'],
    ['I woke up with a stiff cricked neck', 'and can barely turn left']
  ]) add(`Feeling worn down today because ${ache} ${detail}.`, 'health');

  // Frame 6: Lost & misplaced items (16)
  for (const [item, where] of [
    ['my hand-knitted woollen scarf', 'somewhere between the market and the tram'],
    ['my little leather field notebook', 'filled with six months of sketches'],
    ['my favourite brass pencil sharpener', 'on the bench outside the museum'],
    ['one of my fleece-lined cycling gloves', 'along the dark canal path'],
    ['my stamped library return slip', 'before reaching the counter'],
    ['my grandfather pocket magnifying lens', 'during the hillside picnic'],
    ['my insulated steel water bottle', 'at the municipal swimming pool'],
    ['the spare allen key set', 'somewhere in the tall grass by the shed'],
    ['my silver thimble', 'while tidying up the sewing basket'],
    ['the handwritten sourdough recipe card', 'from my aunt kitchen binder'],
    ['my waterproof map case', 'near the windswept summit shelter'],
    ['the little tin of watercolour pans', 'on the ferry bench'],
    ['my wooden knitting needle gauge', 'between the couch cushions'],
    ['the brass cap to my fountain pen', 'somewhere on the commuter platform'],
    ['my woven reed shopping basket', 'by the greengrocer crate'],
    ['the tiny screw from my reading glasses', 'deep in the hallway carpet']
  ]) add(`I am kicking myself for misplacing ${item} ${where}.`, 'lost');

  // Frame 7: Craft & project snags (16)
  for (const [snag, detail] of [
    ['the stoneware pitcher cracked straight down the belly', 'during bisque firing'],
    ['I accidentally cut the linen panel two inches short', 'after measuring twice'],
    ['the dark varnish ran into sticky drips', 'across the sanded tabletop'],
    ['a snapped warp thread tangled the middle', 'of my woven wool scarf'],
    ['the carved lino block chipped right through', 'the finest feather detail'],
    ['watercolour bled muddy brown over', 'the cleanest highlight on my sketch'],
    ['the glue joint slipped crooked overnight', 'while clamped on the bench'],
    ['my knitted sleeve came out noticeably tighter', 'than the finished matching side'],
    ['the hand-planed walnut edge tore out deeply', 'against a hidden knot'],
    ['my soldered copper ring melted slightly', 'when the torch lingered too long'],
    ['the bookbinding spine creased unevenly', 'under the heavy press'],
    ['the dark dye bath came out blotchy grey', 'instead of deep indigo'],
    ['the rusted bolt sheared flush inside', 'my vintage bicycle frame'],
    ['a dropped gouge nicked a deep gouge', 'across the finished birch tray'],
    ['the sewing machine chewed up the hem', 'of my sheer cotton curtain'],
    ['the hand-mixed plaster hardened too quickly', 'inside the mixing bucket']
  ]) add(`Such a setback in the workshop: ${snag} ${detail}.`, 'crafts');

  // Frame 8: Plans disrupted & cancellations (16)
  for (const [plan, why] of [
    ['our long-planned coastal picnic', 'got washed out by relentless sideways rain'],
    ['the community astronomy night', 'was called off under solid thick cloud'],
    ['my weekend pottery workshop', 'closed unexpectedly when the kiln element failed'],
    ['our autumn mountain cottage trip', 'fell through after the road landslide'],
    ['the outdoor folk concert in the park', 'ended early in a thunder squall'],
    ['my Saturday rowing lesson', 'was scrubbed because of heavy river debris'],
    ['the botanical sketching walk', 'got postponed due to flooded footpaths'],
    ['our reunion supper with old friends', 'had to be called off after winter flu'],
    ['the local craft fair stall', 'barely saw a soul through the icy sleet'],
    ['my appointment with the violin luthier', 'got pushed back another three weeks'],
    ['our ferry crossing to the outer island', 'was cancelled over rough swell'],
    ['the heritage steam train excursion', 'got halted halfway by track works'],
    ['my evening stained-glass class', 'folded halfway through the term'],
    ['our birdwatching dawn walk', 'was spoiled by dense zero-visibility fog'],
    ['the choir summer tour', 'lost its venue at the last possible minute'],
    ['my quiet weekend reading retreat', 'was drowned out by emergency roadworks']
  ]) add(`Really disappointed that ${plan} ${why}.`, 'plans');

  // Frame 9: Errands, queues & bureaucratic hassle (16)
  for (const [hassle, detail] of [
    ['the parcel depot sent my box back', 'without ever leaving a card'],
    ['I queued forty minutes at the post office', 'only for the scales to fail'],
    ['the council permit portal crashed right', 'before my renewal form saved'],
    ['the hardware shop sold the very last hinge', 'minutes before I walked in'],
    ['my utility meter reading got misfiled', 'triggering a bewildering double bill'],
    ['the library book I waited months to borrow', 'arrived missing twenty pages'],
    ['the cobbler lost my repair ticket', 'and took an hour hunting my boots'],
    ['the pharmacy ran out of my regular drops', 'until late next week'],
    ['my bank card got locked mid-groceries', 'over an ordinary local purchase'],
    ['the recycling centre turned away my car', 'two minutes after closing time'],
    ['the timber yard cut all four pine boards', 'half an inch too short'],
    ['my train refund claim bounced back', 'over a faded printed timestamp'],
    ['the vet waiting room ran an hour behind', 'with a very restless hound'],
    ['the key cutter cut my spare mortise key', 'slightly out of alignment'],
    ['the dry cleaner misplaced the matching belt', 'to my wool trench coat'],
    ['the florist delivered wilted lilies', 'for my aunt anniversary dinner']
  ]) add(`What an exhausting errand: ${hassle} ${detail}.`, 'errands');

  // Frame 10: Music & study discouragement (16)
  for (const [snag, detail] of [
    ['my violin E string snapped sharply', 'right in the middle of rehearsal'],
    ['I blanked completely on the bridge chords', 'at the open acoustic night'],
    ['my clarinet reed split clean down the tip', 'five minutes before tuning'],
    ['the tricky piano ornament still sounded clunky', 'after an hour of drills'],
    ['my singing voice cracked right on the sustain', 'during evening choir'],
    ['I mixed up the declensions repeatedly', 'in my evening language conversation'],
    ['the cello bow hair went slick and mute', 'just before the chamber piece'],
    ['my watercolour wash dried with harsh blooms', 'in the demonstration class'],
    ['I lost my place in the sight-reading test', 'and scrambled for four bars'],
    ['my fingertips felt bruised and clumsy', 'trying the barre chord shifts'],
    ['the old accordion bass strap snapped loose', 'midway through a polka'],
    ['I struggled to follow the fast radio dialogue', 'in my Italian practice'],
    ['my flute embouchure felt completely flat', 'after taking a week off'],
    ['the sheet music blew off the outdoor stand', 'across the damp lawn'],
    ['my rhythm drifted badly behind the fiddle', 'during the session reel'],
    ['I miscalculated the compass bearing twice', 'in the evening map drill']
  ]) add(`Felt discouraged tonight when ${snag} ${detail}.`, 'music');

  // Frame 11: Pet & animal worries (16)
  for (const [worry, detail] of [
    ['our old terrier limped back from the park', 'with a thorn stuck in her paw'],
    ['the shy ginger cat hid under the bed', 'shaking during the thunderclap'],
    ['our speckled hen looked sluggish and ruffled', 'all morning in the coop'],
    ['the neighbour beagle upset her stomach', 'eating windfall green apples'],
    ['a sparrow knocked itself dizzy against', 'our clean conservatory glass'],
    ['our rescue greyhound cut her ear slightly', 'brushing past briar thorns'],
    ['the pond heron frightened all our goldfish', 'into hiding beneath the rocks'],
    ['our elderly spaniel struggled climbing', 'the steep hallway stairs tonight'],
    ['a swarm of wasps built a nest right', 'beside the garden shed handle'],
    ['our young puppy chewed clean through', 'the leather lead while unattended'],
    ['the backyard robin nest blew down', 'during last night heavy squall'],
    ['our indoor finch seemed strangely quiet', 'through the chilly morning'],
    ['the tortoise refused his leafy greens', 'for the third dull day running'],
    ['our cat brought a soaked field mouse', 'straight onto the hallway rug'],
    ['the stray tabby disappeared from the alley', 'before I fetched his supper'],
    ['our old collie whimpered at the fireworks', 'booming over the rooftops']
  ]) add(`Feeling worried tonight because ${worry} ${detail}.`, 'pets');

  // Frame 12: General tough days (16)
  for (const [day, detail] of [
    ['every small chore seemed to snag twice', 'from breakfast straight through dusk'],
    ['the relentless grey drizzle made the whole house', 'feel heavy and bleak'],
    ['miscommunication over a tiny schedule mix-up', 'left everyone tense and snappy'],
    ['a noisy leaf blower droned right outside', 'my quiet study window all afternoon'],
    ['missing my grandmother old plum cake recipe', 'hit me unexpectedly today'],
    ['juggling three overlapping family errands', 'left me completely wrung out'],
    ['watching the old neighbourhood elm come down', 'felt unexpectedly sad'],
    ['feeling stretched too thin across committee duties', 'finally caught up with me'],
    ['losing half a day chasing a misplaced document', 'ruined my whole rhythm'],
    ['hearing that the corner bookshop is shutting', 'really sank my spirits'],
    ['spending all evening clearing damp cellar boxes', 'left me feeling defeated'],
    ['getting snapped at by an impatient commuter', 'rattled me more than expected'],
    ['realising I missed my cousin recital date', 'made me feel awful'],
    ['waking up already behind on winter chores', 'put a cloud over the morning'],
    ['struggling to focus through noisy hallway repairs', 'wore my patience thin'],
    ['seeing the old wooden pier closed off for good', 'felt genuinely melancholy']
  ]) add(`It has been a heavy stretch because ${day} ${detail}.`, 'mood');

  return list;
}

function generateGreet() {
  const list = [];
  const add = (phrase, domain) => list.push({phrase, primary: 'greet', domain});

  // Frame 1: Morning check-ins (16)
  for (const [detail, spot] of [
    ['with a fresh pot of Assam tea', 'by the sunlit kitchen table'],
    ['watching mist rise off the meadow', 'from the back veranda'],
    ['just back from an early brisk stroll', 'around the village green'],
    ['while the porridge simmers gently', 'on the warm stove'],
    ['listening to sparrows outside', 'the open study window'],
    ['after watering the balcony herbs', 'in crisp dawn air'],
    ['before the bakery queue stretches', 'down the cobbled lane'],
    ['while buttering warm seeded toast', 'at the breakfast nook'],
    ['just settled at my oak desk', 'with a sharpened pencil'],
    ['after feeding the garden robins', 'along the mossy fence'],
    ['with rain tapping lightly', 'on the attic skylight'],
    ['before catching the half-past-eight tram', 'into town'],
    ['just back from swimming morning lengths', 'at the cold lido'],
    ['while waiting for the kettle to rumble', 'in the quiet kitchen'],
    ['with sunlight pouring across', 'the old pine floorboards'],
    ['after bringing the milk bottles in', 'from the chilly step']
  ]) add(`Good morning, dropping in ${detail} ${spot}!`, 'morning');

  // Frame 2: Returning from errands & outings (16)
  for (const [outing, note] of [
    ['the Saturday farmers market', 'with a basket full of crisp apples'],
    ['a long loop along the canal', 'and ready for a warm cuppa'],
    ['the neighbourhood tool shed', 'after returning the extension ladder'],
    ['the public library reading room', 'with three fresh history books'],
    ['the hillside botanical conservatory', 'still smelling of damp ferns'],
    ['morning choir rehearsal', 'feeling cheerful and awake'],
    ['the harbour antique stall', 'carrying a tiny brass compass'],
    ['my afternoon pottery studio session', 'with clay dust still on my cuffs'],
    ['a brisk bike ride across the marsh', 'cheeks pink from the breeze'],
    ['the corner hardware shop', 'armed with fresh cedar wood screws'],
    ['walking the spaniel through the beech woods', 'before the rain started'],
    ['the village repair cafe', 'after helping mend two kettles'],
    ['my weekly Italian conversation table', 'still thinking in phrases'],
    ['a quiet visit to the maritime gallery', 'inspired by old ship models'],
    ['the allotment vegetable beds', 'with muddy boots left at the porch'],
    ['an afternoon sketching by the stone weir', 'back indoors at last']
  ]) add(`Hey there, I am just back from ${outing}, ${note}!`, 'return');

  // Frame 3: Introductions from different spots (16)
  for (const [place, detail] of [
    ['the quiet corner table at the corner roastery', 'waiting for a friend'],
    ['the sunny bench beside the canal lock', 'watching narrowboats pass'],
    ['my grandmother timber porch in the valley', 'enjoying pine air'],
    ['the upper deck of the island ferry', 'pulling out into calm water'],
    ['the wooden shelter halfway up the moor', 'pausing for a flask of broth'],
    ['the quiet attic study overlooking the spire', 'before afternoon chores'],
    ['the bench beneath the old chestnut tree', 'listening to rustling leaves'],
    ['the harbour stone jetty at low tide', 'watching gulls circle'],
    ['the window seat on the highland train', 'gliding past heather hills'],
    ['the sheltered garden greenhouse', 'while soft spring rain falls'],
    ['the tiny stone cottage near the orchard', 'unpacking for the weekend'],
    ['the sunlit bench in the abbey cloister', 'resting tired walking feet'],
    ['the upstairs balcony above the square', 'watching market stalls open'],
    ['the warm fireside corner of the village inn', 'thawing chilly fingers'],
    ['the meadow stile overlooking the brook', 'taking a midday breather'],
    ['the wooden boathouse veranda', 'watching early rowers glide past']
  ]) add(`Hello from ${place}, ${detail}!`, 'location');

  // Frame 4: Evening & afternoon check-ins (16)
  for (const [when, vibe] of [
    ['Good afternoon', 'taking a quiet tea break between garden jobs'],
    ['Evening everyone', 'settling in now that the lamps are lit'],
    ['Hiya', 'popping in for a quick breather after sorting bookshelves'],
    ['Hello again', 'just brewed fresh peppermint tea for the late afternoon'],
    ['Good evening', 'back inside after locking the shed for the night'],
    ['Hey folks', 'checking in while the vegetable soup simmers slowly'],
    ['Warm afternoon greetings', 'resting on the porch out of the bright sun'],
    ['Hi there', 'dropping by once the evening dishes were stacked dry'],
    ['Hello on a quiet Tuesday', 'just opened my notebook for a chat'],
    ['Good evening', 'listening to distant rain while warming by the stove'],
    ['Hey again', 'pausing my woodcarving to say hello for a bit'],
    ['Happy Friday afternoon', 'winding down with a slice of ginger cake'],
    ['Hi everyone', 'just lit the brass desk lamp as dusk settles'],
    ['Hello on a crisp Sunday', 'back from the bakery with warm rolls'],
    ['Good afternoon', 'taking ten peaceful minutes beside the bay window'],
    ['Hey there', 'checking in before evening band practice starts']
  ]) add(`${when}, ${vibe}!`, 'evening');

  // Frame 5: Seasonal & weather greetings (16)
  for (const [weather, line] of [
    ['a bright frosty morning', 'checking in with mittens barely off'],
    ['a golden October afternoon', 'surrounded by falling sycamore leaves'],
    ['a brisk April morning', 'dodging sudden spring hail showers'],
    ['a warm sunlit June evening', 'with swifts wheeling past the roof'],
    ['a hushed snowy Saturday', 'peering out over untouched white lawns'],
    ['a misty November dawn', 'glad to be indoors beside a warm mug'],
    ['a breezy coastal Sunday', 'still catching my breath from the cliffs'],
    ['a lazy August afternoon', 'sitting under the shaded plum tree'],
    ['a clear starry winter evening', 'back from spotting Orion overhead'],
    ['a damp misty March morning', 'watching daffodils open along the path'],
    ['a bright windy September day', 'with washing snapping on the line'],
    ['a mellow May afternoon', 'listening to lawnmowers across the lane'],
    ['a crisp January lunchtime', 'after clearing icicles from the porch'],
    ['a humid July evening', 'with every casement window propped wide'],
    ['a calm pearly February morning', 'watching frost melt off the shed'],
    ['a sunny bank holiday morning', 'with nowhere urgent to rush today']
  ]) add(`Greetings on ${weather}, ${line}!`, 'weather');

  // Frame 6: Casual reconnections after a gap (16)
  for (const [gap, reason] of [
    ['a busy fortnight away', 'helping my aunt paint her hallway'],
    ['a quiet week off the grid', 'camping beside the northern loch'],
    ['several hectic days of moving boxes', 'into our new terraced house'],
    ['a long weekend visiting family', 'down along the southern cliffs'],
    ['a whirlwind week of festival volunteering', 'at the town amphitheatre'],
    ['a few unplugged days', 'restoring the timber garden bench'],
    ['an intense stretch of exam revision', 'finally behind me now'],
    ['a sleepy week recovering from flu', 'and glad to feel myself again'],
    ['ten sunny days touring old hill towns', 'by local bus and rail'],
    ['a busy month of autumn harvest work', 'at the community orchard'],
    ['a quiet retreat at the coastal cottage', 'reading stack after stack'],
    ['a couple of hectic work trips', 'back home with unpacked luggage'],
    ['a long stretch tending the greenhouse', 'during early spring sowing'],
    ['a full week hosting cousins', 'and showing them the harbour walk'],
    ['several days deep in bookbinding', 'for the autumn craft show'],
    ['a restful fortnight by the moor', 'returning with fresh sketches']
  ]) add(`Hello again after ${gap} ${reason}!`, 'reconnect');

  // Frame 7: Starting a hobby/activity session (16)
  for (const [activity, note] of [
    ['my Sunday watercolour sketch session', 'with fresh cobalt pigment ready'],
    ['an evening hour of acoustic guitar scales', 'warming up slowly'],
    ['my Saturday morning bread bake', 'waiting for the yeast sponge'],
    ['a quiet afternoon of family photo sorting', 'with shoeboxes spread out'],
    ['my weekly French reading circle', 'poring over a short novella'],
    ['an hour of careful clockwork cleaning', 'under the bright magnifier'],
    ['my morning stretch and mobility routine', 'before the house wakes'],
    ['an afternoon pruning the climbing vines', 'checking in first'],
    ['my evening crossword over herbal tea', 'ready for a friendly chat'],
    ['a quiet session mending winter knitwear', 'with darning wool laid out'],
    ['my weekend map-plotting for the ridge walk', 'compass beside me'],
    ['an evening of classical vinyl records', 'starting with string quartets'],
    ['my Saturday carpentry bench tidy-up', 'sawdust swept into piles'],
    ['a slow morning pressing autumn leaves', 'between blotting sheets'],
    ['my weekly letter-writing hour', 'fountain pen freshly inked'],
    ['an afternoon cataloguing garden seeds', 'into labelled brown packets']
  ]) add(`Hi there, just starting ${activity}, ${note}!`, 'hobby');

  // Frame 8: Friendly arrivals with visitors/pets (16)
  for (const [companion, scene] of [
    ['our sleepy old spaniel curled by my ankles', 'ready for a quiet morning'],
    ['the ginger cat perched beside my keyboard', 'purring like a kettle'],
    ['my brother visiting from the north', 'brewing coffee in the kitchen'],
    ['two robins hopping right outside the glass', 'keeping me company'],
    ['our rescue lurcher stretched across the sunny rug', 'fast asleep'],
    ['the neighbour tortoise visiting our clover patch', 'munching calmly'],
    ['our striped kitten batting a wool spool', 'under the study table'],
    ['my niece drawing dragons at the dining table', 'saying hello too'],
    ['our backyard hens clucking softly by the step', 'on a bright morning'],
    ['the quiet old hound resting her chin on my boot', 'after her walk'],
    ['a pair of blue tits inspecting the nestbox', 'outside my window'],
    ['my uncle tuning his mandolin in the parlour', 'between tea refills'],
    ['our curious parrot whistling a greeting', 'from the brass perch'],
    ['my cousin folding maps across the floor', 'before our valley hike'],
    ['the tabby cat sunning herself on the sill', 'blinking sleepily'],
    ['our bouncy terrier back from the meadow', 'covered in dry burrs']
  ]) add(`Hello from me and ${companion}, ${scene}!`, 'companions');

  // Frame 9: Cheerful short intros & name/role greetings (16)
  for (const [intro, ctx] of [
    ['Howdy, checking in from the potting shed', 'before repotting ferns'],
    ['Morning all, popping into the room', 'with a freshly sharpened mind'],
    ['Hey there, glad to catch up', 'before the midday post arrives'],
    ['Hello friend, pulling up a wooden stool', 'for a quick breather'],
    ['Hi again, stepping out of the rain', 'and shaking off my coat'],
    ['Good day, pausing at the halfway bench', 'along the river loop'],
    ['Hey, stopping by with warm cinnamon scones', 'just out of the oven'],
    ['Hiya, fresh from tidying the spice shelf', 'and ready to talk'],
    ['Hello there, opening the shutters wide', 'to a pale blue sky'],
    ['Welcome to a peaceful Wednesday', 'dropping in with lemon tea'],
    ['Hey friend, just clocked off my morning shift', 'at the bookshop'],
    ['Good morning from the kitchen counter', 'waiting for the coffee press'],
    ['Hi folks, back online from the village hall', 'after setting up chairs'],
    ['Hello again, taking five calm minutes', 'before the afternoon ferry'],
    ['Hey all, sneaking a hello between coats', 'of pale sage wall paint'],
    ['Greetings from the sunlit conservatory', 'where the figs are budding']
  ]) add(`${intro}, ${ctx}!`, 'casual');

  // Frame 10: Holiday / weekend greetings (16)
  for (const [day, plan] of [
    ['Happy Saturday morning', 'with a slow breakfast and no alarm set'],
    ['Sunday greetings', 'planning nothing brisker than a park stroll'],
    ['Hello from day one of my autumn break', 'bags finally unpacked'],
    ['Good morning on a quiet bank holiday', 'listening to church bells'],
    ['Hey there on the first morning of spring', 'windows flung open'],
    ['Happy solstice morning', 'watching crisp low light on the frost'],
    ['Hello from a lazy midweek day off', 'lingering over roasted coffee'],
    ['Warm weekend greetings', 'just back from the harbour fishmonger'],
    ['Hi there on the eve of our hill trip', 'boots lined up by the door'],
    ['Morning greetings on a rainy Sunday', 'perfect for simmering soup'],
    ['Hello from our quiet seaside weekend', 'salt breeze through the latch'],
    ['Hey folks, kicking off a three-day break', 'with a stack of essays'],
    ['Happy first morning of July', 'picking sweet peas before breakfast'],
    ['Good morning on market Saturday', 'tote bags folded by the stairs'],
    ['Hi all, enjoying an unhurried Friday off', 'pottering in the shed'],
    ['Hello on a crisp New Year week', 'sorting clean blank notebooks']
  ]) add(`${day}, ${plan}!`, 'weekend');

  // Frame 11: Checking in after chores (16)
  for (const [chore, feeling] of [
    ['splitting and stacking the winter birch logs', 'ready to warm up'],
    ['washing down the conservatory panes', 'admiring the bright light'],
    ['mending the loose slate by the garden path', 'dusting off my knees'],
    ['sweeping golden leaves off the stone steps', 'enjoying the crisp air'],
    ['re-potting all the kitchen herbs', 'hands smelling of crushed thyme'],
    ['oiling every squeaky hinge upstairs', 'proud of the quiet doors'],
    ['sorting the attic crate of old postcards', 'feeling nostalgic'],
    ['polishing the copper kettle bright', 'ready for an afternoon brew'],
    ['clearing moss from the brick courtyard', 'taking a well-earned pause'],
    ['folding the line-dried cotton sheets', 'fresh from the afternoon wind'],
    ['re-lining the pantry drawers with paper', 'everything neat again'],
    ['sharpening the kitchen knives on the stone', 'before prepping supper'],
    ['scrubbing the wooden garden benches clean', 'ready for warm weather'],
    ['hanging fresh bird feeders on the apple tree', 'watching finches land'],
    ['unpacking the weekly crate of farm veg', 'admiring purple carrots'],
    ['tidying the workbench chisels into their rack', 'calling it tidy']
  ]) add(`Hi, just came in after ${chore}, ${feeling}!`, 'chores');

  // Frame 12: Warm greetings tied to music/books/food (16)
  for (const [spark, line] of [
    ['a Bach cello suite playing softly', 'saying hello from the living room'],
    ['the scent of toasted cumin drifting out', 'dropping in before lunch'],
    ['a fresh chapter of a maritime novel open', 'waving hello first'],
    ['freshly ground Ethiopian beans blooming', 'morning check-in time'],
    ['rain drumming gently against the porch roof', 'cozy afternoon hello'],
    ['a bowl of ripe blackberries on the desk', 'popping in to say hi'],
    ['the grandfather clock chiming nine', 'starting the morning calmly'],
    ['warm apple turnovers cooling on the rack', 'dropping by to greet you'],
    ['folk fiddles playing on the kitchen radio', 'bright hello from here'],
    ['a fresh bouquet of sweet william on the table', 'cheerful morning hi'],
    ['the fireplace crackling softly with dry ash', 'warm evening hello'],
    ['sunlight glinting off the brass compass', 'hello from the desk'],
    ['freshly baked rosemary rolls cooling', 'stopping by before supper'],
    ['a new sketchbook opened to page one', 'saying hi before drawing'],
    ['soft jazz drifting from the hallway speaker', 'easy evening greetings'],
    ['the teapot snug beneath its knitted cosy', 'hello for the afternoon']
  ]) add(`Hello! With ${spark}, ${line}.`, 'cozy');

  return list;
}

function generateClose() {
  const list = [];
  const add = (phrase, domain) => list.push({phrase, primary: 'close', domain});

  // Frame 1: Cooking & kitchen timers (16)
  for (const [trigger, bye] of [
    ['my roasted root vegetables need turning', 'talk soon'],
    ['the copper kettle is starting to whistle', 'catch you later'],
    ['my sourdough dough is ready for its next fold', 'goodbye for now'],
    ['the stew pot needs skimming before supper', 'see you later'],
    ['the spiced pears are coming out of the oven', 'bye for now'],
    ['the milk for my cocoa is about to simmer over', 'speak soon'],
    ['I need to drain the hand-rolled pasta right now', 'take care'],
    ['the bread tin timer is about to chime', 'see you next time'],
    ['my skillet garlic is turning golden fast', 'catch you soon'],
    ['the custard needs constant whisking on low heat', 'bye until later'],
    ['our guests are arriving for dinner any moment', 'farewell for now'],
    ['the jam pan has finally hit rolling boil', 'talk again soon'],
    ['I have to lift the steamed pudding off the ring', 'goodbye'],
    ['the waffle iron light just turned green', 'see you around'],
    ['the toasted pine nuts will scorch if I wait', 'bye for now'],
    ['supper is being dished up at the dining table', 'catch you tomorrow']
  ]) add(`Heading off because ${trigger}, ${bye}!`, 'kitchen');

  // Frame 2: Commuting & catching departures (16)
  for (const [departure, bye] of [
    ['the quarter-past tram is pulling around the corner', 'see you later'],
    ['my harbour ferry starts boarding in five minutes', 'goodbye for now'],
    ['the country bus stops down the lane shortly', 'talk soon'],
    ['I need to lock my bike before the workshop starts', 'catch you later'],
    ['the evening regional train leaves platform four soon', 'farewell'],
    ['my carpool lift just beeped outside the hedge', 'bye for now'],
    ['I should set off on foot before dusk falls', 'see you soon'],
    ['the shuttle boat across the estuary is casting off', 'take care'],
    ['my station walk takes twenty minutes in this wind', 'speak later'],
    ['the village post van leaves the square at four', 'goodbye'],
    ['I want to reach the hardware shop before closing', 'catch you soon'],
    ['the coastal coach is loading luggage right now', 'bye until later'],
    ['I need to beat the incoming rain along the path', 'see you'],
    ['my cycling buddy is waiting by the canal bridge', 'talk later'],
    ['the last evening ferry horn just sounded twice', 'farewell for now'],
    ['I have to catch the early market bus', 'see you this evening']
  ]) add(`Time to dash because ${departure}, ${bye}!`, 'transit');

  // Frame 3: Bedtime & winding down (16)
  for (const [cue, bye] of [
    ['I am turning off the desk lamp to read in bed', 'goodnight'],
    ['my eyes are getting heavy after a long walk', 'sleep well'],
    ['I have an early dawn start for the ridge hike', 'goodnight for now'],
    ['the rain is lulling me straight toward sleep', 'see you in the morning'],
    ['I am putting the kettle away and locking up', 'goodnight everyone'],
    ['it is past eleven and the house is silent', 'rest well'],
    ['I want to wind down away from screens now', 'catch you tomorrow'],
    ['the fire has burned down to glowing embers', 'goodnight'],
    ['I am closing my notebook for the evening', 'talk tomorrow'],
    ['my pillow is calling after all that gardening', 'sweet dreams'],
    ['I need a solid eight hours before market day', 'goodnight all'],
    ['the hallway clock just struck half past ten', 'see you tomorrow'],
    ['I am switching off the study heater for tonight', 'goodnight'],
    ['my book chapter is ending and I am sleepy', 'bye until morning'],
    ['the spaniel already claimed her bedtime rug', 'goodnight'],
    ['I am calling it a day while the night is calm', 'take care']
  ]) add(`${cue}, ${bye}.`, 'bedtime');

  // Frame 4: Classes, clubs & appointments (16)
  for (const [event, bye] of [
    ['my evening pottery wheel slot begins at seven', 'see you later'],
    ['choir warm-ups start in the parish hall shortly', 'goodbye for now'],
    ['my woodcarving group is unlocking the shed', 'catch you soon'],
    ['the botanical sketching walk meets at the gate', 'bye for now'],
    ['my violin lesson starts in ten minutes', 'speak later'],
    ['the community chess ladder rounds are starting', 'see you next time'],
    ['my swimming lane booking begins on the hour', 'take care'],
    ['the French reading circle is gathering downstairs', 'goodbye'],
    ['my physiotherapy appointment is down the road', 'talk later'],
    ['the volunteer trail briefing starts shortly', 'catch you soon'],
    ['my cello ensemble is tuning up right now', 'bye for now'],
    ['the bookbinding workshop tutor just arrived', 'see you later'],
    ['the astronomy club is setting up telescopes', 'clear skies and bye'],
    ['my rowing crew is carrying the boat out', 'talk soon'],
    ['the village repair cafe doors open at ten', 'goodbye for now'],
    ['the evening lecture at the museum begins soon', 'see you']
  ]) add(`Got to run because ${event}, ${bye}!`, 'classes');

  // Frame 5: Household & pet duties (16)
  for (const [duty, bye] of [
    ['our terrier is nudging her lead by the porch', 'catch you later'],
    ['I need to shut the hens safely inside the coop', 'goodbye for now'],
    ['someone just rang the brass front doorbell', 'talk soon'],
    ['I must bring the dry laundry in before rain hits', 'see you later'],
    ['the parcel courier just pulled up the gravel drive', 'bye for now'],
    ['I need to water the greenhouse tomatoes before dusk', 'take care'],
    ['our elderly cat is demanding her evening supper', 'speak soon'],
    ['I promised to help my neighbour shift a bookcase', 'goodbye'],
    ['the chimney sweep van just parked outside', 'catch you later'],
    ['I have to close the attic skylights against wind', 'bye for now'],
    ['my sister is calling on the hallway landline', 'talk later'],
    ['I need to check the cellar dehumidifier tank', 'see you soon'],
    ['the wood stove needs two dry ash logs right now', 'goodbye'],
    ['our puppy wants a quick trot round the garden', 'bye until later'],
    ['the window cleaner just propped his ladder up', 'catch you soon'],
    ['I have to clear the dining table before guests arrive', 'see you']
  ]) add(`Signing off now since ${duty}, ${bye}!`, 'duties');

  // Frame 6: Short friendly farewells (16)
  for (const [bye, tail] of [
    ['Thanks for the lovely chat', 'wishing you a peaceful evening'],
    ['That wraps up everything I needed', 'catch you another day'],
    ['I will leave you to your afternoon', 'take good care'],
    ['Good talking with you today', 'until next time'],
    ['Signing out with a clear desk', 'all the best for now'],
    ['I am off to enjoy the sunshine', 'speak again soon'],
    ['Time to step away and stretch my legs', 'bye for today'],
    ['Appreciate the calm company', 'see you next week'],
    ['Closing up my notes for today', 'farewell for now'],
    ['Heading outdoors while the sky stays bright', 'catch you later'],
    ['I will check back in after the weekend', 'take care'],
    ['Off to put the kettle on and read', 'goodbye for now'],
    ['That is plenty for one afternoon', 'talk again soon'],
    ['Stepping away from the table now', 'have a gentle evening'],
    ['Packing my satchel and heading homeward', 'see you soon'],
    ['All sorted on my end', 'so long for now']
  ]) add(`${bye}, ${tail}.`, 'friendly');

  // Frame 7: Device / battery / connectivity endings (16)
  for (const [tech, bye] of [
    ['my tablet screen just flashed five percent charge', 'catch you later'],
    ['the cottage router gets switched off at dusk', 'goodbye until tomorrow'],
    ['my laptop fan is begging for a rest', 'talk soon'],
    ['our train is about to enter the mountain tunnel', 'see you on the other side'],
    ['the rural signal drops past the next headland', 'bye for now'],
    ['I forgot my charger back at the flat', 'speak once I plug in'],
    ['the ferry leaves coastal coverage in two minutes', 'farewell for now'],
    ['my e-reader battery is nearly empty', 'goodnight'],
    ['the library computer terminal session ends shortly', 'goodbye'],
    ['I am switching my handheld to flight mode', 'catch you after landing'],
    ['the study power strip needs unplugging for storms', 'bye for now'],
    ['my portable hotspot data is nearly spent', 'talk later'],
    ['the cafe closes its tables in five minutes', 'see you soon'],
    ['I am shutting the lid before the battery drops', 'take care'],
    ['the storm is rattling the overhead phone wire', 'goodbye for now'],
    ['the co-working room lights are dimming for close', 'see you tomorrow']
  ]) add(`Logging off quickly because ${tech}, ${bye}.`, 'device');

  // Frame 8: Hobby & work focus sign-offs (16)
  for (const [focus, bye] of [
    ['I need both hands free to clamp this walnut frame', 'catch you later'],
    ['the wet oil paint needs blending before it tacks', 'bye for now'],
    ['I am diving into two quiet hours of score study', 'talk later'],
    ['my freshly mixed stoneware glaze needs dipping', 'see you soon'],
    ['I am heading down to the darkroom to print', 'goodbye for now'],
    ['my linocut ink is rolled and ready to press', 'speak later'],
    ['I want to finish weaving this wool stripe cleanly', 'bye until later'],
    ['the fresh beeswax coat needs buffing while warm', 'take care'],
    ['I am going offline to draft my museum essay', 'catch you tomorrow'],
    ['my acoustic recording session is about to roll', 'goodbye'],
    ['the watercolour paper is damp and ready to paint', 'see you later'],
    ['I need quiet focus to balance the club ledger', 'bye for now'],
    ['I am soldering the stained-glass border next', 'talk soon'],
    ['my garden soil beds are calling while dry', 'catch you this evening'],
    ['I am heading up to tune the brass reeds', 'farewell'],
    ['the glue brush is out and ready for assembly', 'see you later']
  ]) add(`Stepping away now as ${focus}, ${bye}!`, 'focus');

  // Frame 9: Travel & trip departures (16)
  for (const [trip, bye] of [
    ['we are loading the panniers for our coastal ride', 'see you Sunday'],
    ['our sleeper cabin boarding starts shortly', 'bye until next week'],
    ['I am locking the cottage shutters before heading north', 'farewell'],
    ['the walking group is lacing boots outside', 'catch you after the hike'],
    ['my ferry crossing to the peninsula leaves at dawn', 'goodbye for now'],
    ['we are setting off for my cousin wedding', 'talk next Tuesday'],
    ['I am heading to the hills with zero reception', 'see you next Monday'],
    ['the coach to the botanical festival departs soon', 'bye for now'],
    ['my luggage is strapped and the taxi is outside', 'take care'],
    ['we are launching the canoes into the upper river', 'catch you later'],
    ['I am off to spend three days with my grandparents', 'speak soon'],
    ['our cycling tour rolls out from the square', 'farewell for now'],
    ['the boat skipper is untying the bow rope', 'see you back ashore'],
    ['I am checking out of the guesthouse now', 'goodbye'],
    ['we are driving over the pass before snow arrives', 'talk later'],
    ['my hostel walking tour begins in five minutes', 'catch you soon']
  ]) add(`Saying goodbye for the trip because ${trip}, ${bye}!`, 'travel');

  // Frame 10: Mealtime & break endings (16)
  for (const [meal, bye] of [
    ['lunch is ready on the courtyard bench', 'talk this afternoon'],
    ['my midday break ends in three minutes', 'catch you later'],
    ['tea and scones are waiting in the parlour', 'bye for now'],
    ['everyone is sitting down for Sunday roast', 'see you later'],
    ['the soup bowls are steaming on the table', 'goodbye for now'],
    ['I am stepping out for a quick sandwich walk', 'speak soon'],
    ['coffee with my old mentor starts downstairs', 'take care'],
    ['our picnic basket is packed for the meadow', 'bye until later'],
    ['breakfast pancakes are hitting the warm plates', 'catch you soon'],
    ['I am ducking back into the archive stacks', 'goodbye'],
    ['the afternoon bell just ended my tea pause', 'talk tonight'],
    ['my neighbour brought fresh plum tart over', 'see you later'],
    ['supper prep cannot wait another minute', 'bye for now'],
    ['I am heading to the bakery before it clears out', 'catch you soon'],
    ['my friend just waved from the cafe window', 'goodbye'],
    ['our family board game night is starting up', 'goodnight and bye']
  ]) add(`I will head off now since ${meal}, ${bye}!`, 'meals');

  // Frame 11: Weather-driven endings (16)
  for (const [weather, bye] of [
    ['the sun finally broke out and I want a walk', 'catch you later'],
    ['thunder is rolling right over the rooftops', 'bye for now'],
    ['a clear frosty evening calls for stargazing', 'goodnight'],
    ['the gale is rattling the garden shed latch', 'talk soon'],
    ['fresh snow just began drifting past the panes', 'see you later'],
    ['the heat finally eased so I can weed outside', 'goodbye for now'],
    ['heavy hail is hammering the greenhouse glass', 'catch you soon'],
    ['the sunset over the bay is too good to miss', 'bye for now'],
    ['the morning fog cleared for our coastal stroll', 'speak later'],
    ['a rainbow just appeared above the orchard', 'see you soon'],
    ['the wind died down enough to stain the fence', 'goodbye'],
    ['golden hour light is hitting the cliffs now', 'talk later'],
    ['frost warnings mean covering the tender figs', 'bye for now'],
    ['calm glassy water means an early kayak paddle', 'catch you later'],
    ['dry breezy weather is ideal for airing rugs', 'see you soon'],
    ['the dusk mist is rising softly over the brook', 'goodnight']
  ]) add(`Ducking out now because ${weather}, ${bye}!`, 'weather');

  // Frame 12: Seasonal / weekly sign-offs (16)
  for (const [note, bye] of [
    ['closing up the study for Friday afternoon', 'have a restful weekend'],
    ['wrapping up my Wednesday errands list', 'see you on Thursday'],
    ['tucking the garden tools away for Sunday evening', 'goodnight'],
    ['finishing my final chapter before turning in', 'bye until tomorrow'],
    ['putting the kettle off the hob for the night', 'take care'],
    ['heading off to meet the evening ferry passengers', 'catch you later'],
    ['locking the bicycle shed before midnight', 'goodnight'],
    ['leaving the desk tidy for Monday morning', 'goodbye until next week'],
    ['turning the calendar page and calling it done', 'speak soon'],
    ['winding the hallway pendulum before bed', 'sleep well'],
    ['stepping outside to latch the timber gate', 'bye for now'],
    ['folding up my embroidery hoop for tonight', 'goodnight everyone'],
    ['stacking the library returns by the doorway', 'see you tomorrow'],
    ['pouring the last mug of chamomile and signing out', 'rest well'],
    ['heading down to catch the evening bell ringing', 'farewell for now'],
    ['waving goodbye from the porch steps', 'until we talk again']
  ]) add(`${note.charAt(0).toUpperCase() + note.slice(1)}, ${bye}.`, 'weekly');

  return list;
}

function build() {
  const all = [
    ...generateAcknowledge(),
    ...generateCelebrate(),
    ...generateEmpathise(),
    ...generateGreet(),
    ...generateClose()
  ];

  // Verify exact counts and strict uniqueness
  const byAction = {};
  const seen = new Set();
  for (const item of all) {
    byAction[item.primary] = (byAction[item.primary] || 0) + 1;
    const k = norm(item.phrase);
    if (seen.has(k)) throw Error('Duplicate distractor phrase: ' + item.phrase);
    if (item.phrase.length > 180) throw Error('Too long: ' + item.phrase);
    seen.add(k);
  }
  if (all.length !== 960) throw Error(`Expected 960 distractors, got ${all.length}`);
  for (const a of ['acknowledge', 'celebrate', 'close', 'empathise', 'greet']) {
    if (byAction[a] !== 192) throw Error(`Action ${a} count mismatch: ${byAction[a]}`);
  }

  // Interleave actions deterministically via seeded shuffle so prefixes are action-balanced
  const shuffled = shuffle(all, rng(213001)).map((row, idx) => ({
    id: `dist-${String(idx).padStart(4, '0')}`,
    phrase: row.phrase,
    primary: row.primary,
    domain: row.domain
  }));

  fs.writeFileSync(OUT, JSON.stringify(shuffled, null, 2) + '\n');
  const digest = crypto.createHash('sha256').update(fs.readFileSync(OUT)).digest('hex');
  console.log(`Wrote ${shuffled.length} distractors (${JSON.stringify(byAction)}), SHA-256: ${digest}`);
}

build();
