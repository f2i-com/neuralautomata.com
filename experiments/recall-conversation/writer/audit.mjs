// Evaluation-only spellings and reference answers. The training program
// reads no files in this module. Every subject-value pairing is tested.
const people=['Xanthe','Rui','Esme','O’Neill','André','Tarik','Priya','Sol Kim'];
const row=(relation,...values)=>values.map(x=>[relation,x]);
const values={
  link:[['mentor','Nour'],['friend','Kaya'],['coach','Wilf'],['tutor','Kei'],
    ['advisor','Mina'],['teacher','Tala'],['trainer','Johan'],['neighbour','Zélie']],
  city:row('city','Berlin','Quito','Tunis','Osaka','Cali','Bruges','Mumbai','Cape Town'),
  instrument:row('instrument','violin','saxophone','harp','electric bass','viola','flute','the oud','a banjo'),
  hobby:row('hobby','pottery','stamp collecting','sewing','cycling','chess','rock climbing','reading','origami'),
  job:row('job','architect','cashier','university tutor','optician','MRI technician','an editor','cartographer','a sculptor'),
  sport:row('sport','basketball','diving','rugby','hockey','skiing','volleyball','fencing','cricket'),
  preference:row('preference','cherries','green tea','jazz','bread','puzzles','apples','short walks','hiking'),
  workplace:row('workplace','Juniper Press','Cloud Studio','Teal Market','Coast Museum','Pine Works','Grey Academy','Loft Labs','Mesa Gallery'),
  employer:row('employer','Coral Works','Amber Workshop','Kite Press','Port Museum','Haze Media','Oak Craft','Basil Kitchen','Dune Designs'),
  language:row('language','French','Korean','German','Japanese','Spanish','Bengali','Swahili','Polish'),
  birthday:row('birthday','5 April','10 July','16 March','1 October','14 June','8 August','20 January','24 December'),
  birthplace:row('birthplace','Kigali','Cordoba','Lisbon','New Delhi','Singapore','Kyiv','Zürich','Hobart'),
  attribute:[['favourite colour','red'],['favorite color','royal blue'],['pet','Daisy'],['favourite food','soup'],
    ['school','Garden Academy'],['country','Brazil'],['constellation','Orion'],['nickname','Fox']],
  custom:[['moon sign','Gemini'],['tram pass','A12'],['garden plot','B-16'],['ferry stop','Cobalt Cove'],
    ['library card','K-109'],['café order','cortado'],['orchard variety','Pink Lady'],['bus line','21C']]
};
export const seed=935182;
const articleJob=['an architect','a cashier','a university tutor','an optician','an MRI technician','an editor','a cartographer','a sculptor'];
export function* cases(){
  let state=seed;
  function random(){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state;
  }
  for(const [kind,labels] of Object.entries(values))for(const subject of people){
    for(const [index,[relation,value]] of labels.entries()){
      const fact={subject,relation,value};
      for(let i=0;i<16;i++)yield {kind,fact,index,seed:random()};
    }
  }
}

// Independent surface-level expectations, including punctuation, article
// choice and value preservation. Does not invoke the production renderer.
export function oracle({kind,fact,index}){
  const {subject:s,value:v,relation:r}=fact;
  const noun=articleJob[index], inst=index>=6?v:'the '+v;
  const owner=s+'’s ', attribute=owner+r;
  switch(kind){
    case 'link':return [attribute+' is '+v,v+' is '+attribute,s+' has '+v+' as '+(r==='advisor'?'an ':'a ')+r];
    case 'city':return [s+' lives in '+v,owner+'home city is '+v,v+' is where '+s+' lives'];
    case 'instrument':return [s+' plays '+inst,'The instrument '+s+' plays is '+inst,owner+'instrument is '+inst];
    case 'hobby':return [s+' enjoys '+v+' as a hobby',owner+'hobby is '+v,'For fun, '+s+' enjoys '+v];
    case 'job':return [s+' works as '+noun,s+' is '+noun,'By profession, '+s+' is '+noun];
    case 'sport':return [owner+'sport is '+v,'For sport, '+s+' takes part in '+v,s+' takes part in '+v];
    case 'preference':return [s+' likes '+v,s+' is fond of '+v,s+' enjoys '+v];
    case 'workplace':return [s+' works at '+v,v+' is where '+s+' works',owner+'workplace is '+v];
    case 'employer':return [s+' works for '+v,v+' employs '+s,owner+'employer is '+v];
    case 'language':return [s+' speaks '+v,'The language '+s+' speaks is '+v,owner+'language is '+v];
    case 'birthday':return [owner+'birthday is '+v,'I have '+v+' as '+owner+'birthday','The birthday I have for '+s+' is '+v];
    case 'birthplace':return [s+' was born in '+v,v+' is where '+s+' was born',owner+'birthplace is '+v];
    case 'attribute':return [attribute+' is '+v,'I have '+v+' listed as '+attribute,'The '+r+' I have for '+s+' is '+v];
    case 'custom':return ['For '+s+', I have '+v+' under “'+r+'”','I have '+v+' listed under “'+r+'” for '+s,s+' has '+v+' listed under “'+r+'”'];
  }
}
