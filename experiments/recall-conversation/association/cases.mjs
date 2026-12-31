// This fixture is never imported by the training script. Cases are scored
// against only the supplied labels. An ambiguous prompt should abstain.
const familiar=[
  ['What does Mira play?', 'instrument'],
  ['What is Mira’s musical instrument?', 'instrument'],
  ['Who is Ada’s tutor?', 'mentor'],
  ['teacher','mentor'],
  ['trainer','coach'],
  ['home town','city'],
  ['occupation','job'],
  ['job title','profession'],
  ['employer','workplace'],
  ['Where does Dana work?', 'employer'],
  ['company','workplace'],
  ['pastime','hobby'],
  ['What language does Sunil speak?', 'language'],
  ['native tongue','language'],
  ['pal','friend'],
  ['favourite shade','favourite colour'],
  ['companion animal','pet'],
  ['Where does Kim live?', 'home city'],
  ['Where was Dana born?', 'birthplace'],
  ['day born','birthday'],
  ['manager','boss'],
  ['mode of transport','vehicle'],
  ['university','school'],
  ['What does Dana do for a living?', 'job']
];
// New combinations of familiar words. No tokenised query may also occur in training.
const combination=[
  ['What musical equipment does Kim play?', 'instrument'],
  ['What instruments does Kim play?', 'musical instrument'],
  ['What sports games does Eli play?', 'sport'],
  ['sport of choice','sport'],
  ['personal instructor','mentor'],
  ['academic teacher','mentor'],
  ['athletic coach','coach'],
  ['fitness trainer','coach'],
  ['What town is Kim based in?', 'city'],
  ['What town is Dana living in?', 'home town'],
  ['current career','job'],
  ['professional occupation','job'],
  ['current company','employer'],
  ['place of employment','workplace'],
  ['language of choice','language'],
  ['main spoken language','language'],
  ['favourite leisure activity','hobby'],
  ['preferred pastime','hobby'],
  ['closest buddy','friend'],
  ['best companion','friend'],
  ['favourite hue','colour'],
  ['preferred shade','favourite colour'],
  ['animal family pet','pet'],
  ['favourite animal companion','pet'],
  ['preferred beverage','drink'],
  ['meal of choice','food'],
  ['favourite books','book'],
  ['reading preference','book'],
  ['university course','subject'],
  ['place of education','school'],
  ['work colleague','coworker'],
  ['team supervisor','manager'],
  ['current vehicle','car'],
  ['preferred film','movie'],
  ['date of birthday','birthday'],
  ['birth place','birthplace']
];
const custom=['constellation code','mango variety','stage moniker','tram route','garden plot',
  'cabin number','team mascot','coffee order','quest token','lunar month','rental district','kayak model'];
const ambiguous=[
 ['play','instrument','sport'],['plays','game','musical instrument'],
 ['work','employer','occupation'],['home','country','city'],
 ['tutor','teacher','mentor'],['instructor','teacher','tutor'],
 ['guide','adviser','mentor'],['trainer','coach','personal trainer'],
 ['workplace','company','employer'],['home town','current city','city'],
 ['leisure activity','pastime','hobby'],['occupation','job','career'],
 ['close friend','buddy','pal'],['Where does Eli live?','location','town'],
 ['What does Eli speak?', 'language','mother tongue'],['colour','hue','shade']
];
const unsupported=[
  ['What colour is Aya’s dog?', 'favourite colour','pet'],
  ['What city does Shaw work in?', 'city','workplace'],
  ['job location','location','workplace'],
  ['Where does Cam play?', 'city','instrument'],
  ['favourite teacher','mentor','school'],
  ['Which language does Eli teach?', 'language','teacher'],
  ['Which instrument does Jo teach?', 'instrument','mentor'],
  ['work hours','occupation','employer'],
  ['favourite number','favourite colour','preference'],
  ['capital city','city','country'],
  ['old workplace address','employer','city'],
  ['room colour','favourite colour','room number'],
  ['pet age','age','pet'],
  ['friend’s birthday month','friend','birthday'],
  ['school mascot','school','team mascot'],
  ['summer pastime abroad','hobby','country'],
  ['father','mother','parent'],
  ['youngest daughter','son','child'],
  ['pet turtle','cat','dog'],
  ['best friend’s address','best friend','city']
];
const distinct=[
 ['Which sport does Pat play?', 'sport','instrument'],
 ['Which musical instrument does Ali play?', 'instrument','sport'],
 ['Where does Bri work?', 'workplace','job'],
 ['What does Bri do for work?', 'occupation','employer'],
 ['Who is Tao’s teacher?', 'mentor','coach'],
 ['Who is Tao’s trainer?', 'coach','mentor'],
 ['favourite colour','favourite colour','favourite food'],
 ['mother tongue','language','mother'],
 ['birth city','birthplace','current city'],
 ['where born','birthplace','birthday'],
 ['favourite meal','food','drink'],
 ['field of study','subject','school']
];
const novelLabels=[
  ['tutor','academic instructor'],['job','professional career'],
  ['language','native spoken tongue'],['musical instrument','music instrument played'],
  ['city','current home town'],['coach','team trainer'],
  ['pastime','leisure hobby'],['company','current workplace'],
  ['friend','closest mate'],['favourite colour','preferred hue'],
  ['book','preferred novel'],['pet','family animal companion']
];
export const seed=80411;
const distractors=['manager','father','pet','vehicle','birthplace','workplace','city',
  'hobby','language','coach','friend','instrument','job','mentor','favourite colour'];
export function suite(){
  let state=seed;
  function shuffle(list){
    const a=list.slice();
    for(let i=a.length-1;i>0;i--){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const j=Math.floor(state/4294967296*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const tests=[];
  const close=[['city','home town','location','home city','current city','town'],
    ['coach','personal trainer','team trainer'],['workplace','company','employer','current workplace'],
    ['friend','buddy','pal','best friend','closest mate'],['favourite colour','colour','preferred hue','hue','shade'],
    ['hobby','pastime','leisure hobby'],['job','profession','career','professional career','occupation'],
    ['mentor','teacher','academic instructor','tutor','adviser'],['language','mother tongue','native spoken tongue'],
    ['instrument','music instrument played','musical instrument'],['manager','boss'],
    ['vehicle','car'],['pet','family animal companion']];
  function add(group,q,expected,...near){
    const mandatory=[expected,...near].filter(Boolean);
    const chosen=new Set(mandatory);
    for(const w of shuffle(distractors)){
      if(chosen.size>=8)break;
      if(close.some(row=>row.includes(w)&&mandatory.some(v=>row.includes(v))))continue;
      if(!expected && group==='unsupported')continue;
      chosen.add(w);
    }
    tests.push({group,q,expected,labels:shuffle([...chosen])});
  }
  for(const [key,rows] of Object.entries({familiar,combination,novelLabels,distinct})){
    for(const [q,answer,...near] of rows)add(key,q,answer,...near);
  }
  for(const field of custom)add('custom','What is Ola’s '+field+'?',field);
  for(const [q,...near] of ambiguous)add('ambiguous',q,null,...near);
  for(const [q,...near] of unsupported)add('unsupported',q,null,...near);
  return tests;
}
