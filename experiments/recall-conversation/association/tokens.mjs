// Remove a single named subject when handling a question. The calling
// planner can also pass just the field phrase. No person list is retained.
const words = text => String(text??'').normalize('NFC').toLowerCase()
  .replace(/[‘’]/g,"'").replace(/\b(what|who|where|which)'s\b/g,'$1 is')
  .replace(/'s\b/g,'').replace(/\bfavorite\b/g,'favourite')
  .replace(/\bcolor\b/g,'colour').match(/[\p{L}\p{M}\p{N}]+/gu)||[];

const ignored = new Set(('a an the what who whom which whose can could would should please tell me know remember remind my your their his her i we you they he she it them him is are am was were does did has have of for to by with in at on from that if this there most really usually currently now also again these days called named say name').split(' '));
export function surface(text) {
  return words(text).join(' ');
}
export function tokens(text,question=false) {
  let s=String(text??'').normalize('NFC').trim().replace(/[‘’]/g,"'");
  if(question){
    // Keep the preposition in "who does ... work for". "Where" and
    // "work" together also convey a different meaning from "what work".
    s=s.replace(/\b(?:who|whom|what|where|which)'s\b/gi,m=>m.slice(0,-2)+' is')
      .replace(/\bdo you (?:remember|know)\b/gi,' ')
      .replace(/\b(?:does|did|do)\s+(?:[\p{L}\p{M}-]+'s\s+)*[\p{L}\p{M}-]+(?=\s)/iu,' ')
      .replace(/\b((?:[Ww]hat|[Ww]hich)\s+[\p{L}\p{M}-]+\s+(?:is|was|are|were))\s+[\p{Lu}][\p{L}\p{M}-]+(?=\s)/gu,'$1')
      .replace(/\bwho\s+([a-z]+s|taught)\s+(?:[\p{L}\p{M}-]+'s\s+)*[\p{L}\p{M}-]+\s*[?.!]?$/iu,
        (m,v)=>/^(is|was|does|has)$/i.test(v)?m:v)
      .replace(/\b(where|when|how old)\s+(?:is|are|was|were)\s+[\p{L}\p{M}-]+(?=\s|[?.!]|$)/giu,'$1 ')
      .replace(/(^|\s)(?!what's\b|who's\b|where's\b|which's\b)[\p{L}\p{M}-]+'s(?=\s)/giu,'$1')
      .replace(/\b(?:of|for)\s+[\p{Lu}][\p{L}\p{M}-]+\s*[?.!]?$/u,'')
      .replace(/\b(work|works|working)\s+for\b/gi,'$1 forwhom');
  }
  return words(s).filter(w=>!ignored.has(w));
}
export function features(tokens) {
  const out=[...new Set(tokens)];
  for(let i=1;i<tokens.length;i++)out.push(tokens[i-1]+'_'+tokens[i]);
  return out;
}
