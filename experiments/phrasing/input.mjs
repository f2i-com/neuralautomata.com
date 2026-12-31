// Keep the sentence in the user's word order. Name and colour are returned for
// displaying the selection only. The network receives the entire token stream.
const aliases=new Map([['favorite','favourite'],['color','colour'],['gray','grey']]);
const example='Try “Mira likes teal” or “What does Mira like?”';

export function parseTurn(raw,vocab){
  if(typeof raw!=='string'||!raw.trim())throw Error(example);
  if(raw.length>240)throw Error('Use one short sentence of up to 24 words.');
  const line=raw.trim().replace(/[‘’]/g,"'").replace(/\s+/g,' ');
  const body=line.replace(/[.!?]+$/,'').trim();
  if(!/^[a-zA-Z ,']+$/.test(body)||/^,|,$|,,/.test(body))
    throw Error('Use one sentence with words and an optional comma. '+example);
  if(/\b(not|no|never|neither|without|cannot|[a-z]+n't)\b/i.test(body))
    throw Error('This model only understands positive preferences. State the colour the person likes.');

  const words=body.toLowerCase().replace(/([a-z])'s\b/g,"$1 's").split(/[ ,]+/).map(w=>aliases.get(w)||w);
  if(words.length<3||words.length>24)throw Error('Use 3 to 24 words. '+example);
  const index=new Map(vocab.map((word,id)=>[word.toLowerCase(),id]));
  const ids=words.map((w,i)=>{
    const id=index.get(w);
    if(id===undefined)throw Error('Unknown word “'+w.slice(0,24)+'”. '+example);
    if(w==="'s"&&(!i||words[i-1]==="'s"))throw Error('Check the apostrophe. '+example);
    return id;
  });
  const names=ids.filter(i=>i>=12&&i<20),colours=ids.filter(i=>i>=20&&i<32);
  if(names.length!==1)throw Error('Use one name from this list. '+vocab.slice(12,20).join(', ')+'.');
  if(colours.length>1)throw Error('Give one colour at a time. '+example);

  // A yes/no question must never be mistaken for a new preference, even when
  // the final question mark is missing. “Blue is what ...” is a statement.
  const has=pattern=>words.some(w=>pattern.test(w));
  const topic=has(/^(?:favourite|choice|preference|colour|fond|fan|like|likes|prefer|prefers|love|loves|pick|choose|chooses)$/);
  const lead=words.find(w=>!['please','right','now','these','days'].includes(w));
  const request=words.some((w,i)=>w==='what'&&!['is',"'s"].includes(words[i-1]))||
    has(/^(?:which|does|do|tell|remind|can|could|you)$/)||lead==='is'||lead==='would';
  const asks=line.includes('?')||request;
  if(colours.length&&asks)throw Error('Ask without giving the answer. Try “What does Mira like?”');
  let kind;
  if(!colours.length){
    if(!asks||!topic)throw Error('Give one colour or ask about a favourite. '+example);
    kind='ask';
  }else{
    const positive=has(/^(?:likes|prefers|loves|chooses|goes|is|pick|choose|has)$/)||
      (words.includes("'s")&&(topic||words.includes('it')));
    if(!positive)throw Error('State one preference. '+example);
    kind='teach';
  }
  const end=kind==='teach'?'.':'?';
  ids.push(index.get(end));
  return {kind,ids,text:body.replace(/ +'/g,"'")+end,name:vocab[names[0]],
    colour:colours.length?vocab[colours[0]]:null};
}
