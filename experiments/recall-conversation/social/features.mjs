// The same local word and character features are used in training and inference.
export const width=4096;
export function words(text){
  return text.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'")
    .replace(/\bi'm\b/g,'i am').replace(/\bit's\b/g,'it is').replace(/\byou're\b/g,'you are')
    .replace(/\bwhat's\b/g,'what is').replace(/\bhow's\b/g,'how is')
    .replace(/'/g,'').match(/[\p{L}\p{N}]+|[👋😊😂😢]/gu)||[];
}
function bucket(key){
  let h=2166136261;
  for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
  return (h>>>0)%width;
}
const light=new Set('the i you my your to do me a is am are please can tell for of about what it how have'.split(' '));
export function features(tokens){
  const x=new Map();
  function add(label,weight){const i=bucket(label);x.set(i,(x.get(i)||0)+weight)}
  for(const [i,w] of tokens.entries()){
    const scale=light.has(w)?.42:1;
    add('w'+w,2*scale);
    if(i)add('p'+tokens[i-1]+' '+w,1.2);
    const t='^'+w+'$';
    for(let j=0;j<t.length-2;j++)add('t'+t.slice(j,j+3),scale*1.75/Math.sqrt(w.length));
  }
  const norm=Math.sqrt([...x.values()].reduce((s,n)=>s+n*n,0))||1;
  return [...x].map(([i,v])=>[i,v/norm]);
}
