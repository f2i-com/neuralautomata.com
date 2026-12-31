import '../texture/texture.js';
const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
const svg = body => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 190" fill="none">'+body+'</svg>';
const wave = (i,j) => Math.sin(i*.74+j*.63)*Math.cos(j*.6-i*.32);
const squares = (n,m,rule,size=9) => repeat(n,i=>repeat(m,j=>{
  const val=rule(i,j);
  if(!val)return '';
  return '<rect x="'+i*10+'" y="'+j*10+'" width="'+size+'" height="'+size+'" fill="#164dfa" opacity="'+val.toFixed(2)+'"/>';
}));
const grid = (x,y,w,h) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" stroke="#2357f5" fill="#f4f8ff" stroke-width="1.1"/>';
const memory = svg(repeat(3,j=>{
  const matrix = squares(16,8,(x,y)=>.06+Math.pow(Math.abs(wave(x+j*2,y+j)),1.1)*.94);
  return '<g transform="translate(200 '+(12+j*36)+') scale(1 .46) rotate(45) translate(0 0) scale(.71 1.42)">'+grid(-5,-5,170,90)+matrix+'</g>';
}).replaceAll('scale(1 .46)','scale(1.36 .56)'));
const language=svg(
  repeat(13,i=>{
    let x=20+i*30, b='';
    for(let j=0;j<4;j++){
      const up=j%2===0?-1:1, end=x+30*(2+j*2);
      if(end>380)continue;
      b+='<path d="M'+x+' 95 C'+x+' '+(95+up*(j+1)*27)+' '+end+' '+(95+up*(j+1)*27)+' '+end+' 95" stroke="#1951eb" opacity="'+(.84-.155*j)+'"/>';
    }return b;
  })+repeat(13,i=>{
    const x=20+i*30,on=i===8||i===9||i===10||i===11||i===12;
    return '<rect x="'+(x-12)+'" y="81" width="24" height="28" rx="3" fill="'+(on?'#2054f6':'#f7faff')+'" stroke="#1952f8"/><text x="'+x+'" y="100" text-anchor="middle" font-family="monospace" font-size="14" fill="'+(on?'white':'#1949d8')+'">'+'The␣red␣robo?'[i]+'</text>';
  }));
async function texture(){
  const {before}=await NATexture.run({seed:49196,style:0});
  // Render equal-value bands of the frozen texture with horizontal runs.
  const paths=Array(6).fill('');
  for(let j=0;j<48;j++){
    let x=0;
    while(x<96){
      const value=x=>Math.floor((before[(j+24)*96+x]+1)*2.99999);
      const col=value(x),start=x++;
      while(x<96&&value(x)===col)x++;
      paths[col]+='M'+start+' '+j+'h'+(x-start)+'v1H'+start+'Z';
    }
  }
  return svg('<g transform="scale(4.17)" shape-rendering="crispEdges">'+paths.map((d,i)=>'<path fill="'+['#1441ca','#2154f8','#88adfc','#bccfff','#dce7ff','#f1f5ff'][i]+'" d="'+d+'"/>').join('')+'</g>');
}
export const art={
  memory,language,texture:await texture(),
  stories:svg(repeat(6,i=>'<g transform="translate('+(80+i%2*10)+' '+(27+i*24)+')">'+repeat(21,j=>'<rect x="'+j*11+'" y="0" height="14" width="9" fill="#1554f7" opacity="'+(j%6===0?0:Math.abs(wave(i,j))+.1)+'"/>')+'</g>')),
  relay:svg(repeat(7,i=>{
    const x=50+i*50,y=i%2?133:57;
    return (i===6?'':'<path d="M'+x+' '+y+'L'+(x+50)+' '+(190-y)+'" stroke="#1853fc" stroke-width="2"/>')+'<circle cx="'+x+'" cy="'+y+'" r="17" fill="#edf3ff" stroke="#1554f7"/><circle cx="'+x+'" cy="'+y+'" r="7" fill="#1554f7"/>';
  })),
  growth:svg(squares(40,19,(x,y)=>{const a=Math.abs(x-12)+Math.abs(y-7),b=Math.abs(x-28)+Math.abs(y-12);return a<9||b<6?1-Math.min(a,b)*.085:.08}))
};
