import {WIDTH,HEIGHT,trafficPlot,clockPlot,tracePlot} from '../src/followup-plots.mjs';
import {clock} from '../experiments/clock/index.mjs';
import {traffic} from '../experiments/traffic/index.mjs';
import {influence} from '../experiments/influence/index.mjs';

// Build SVGs from the actual trial frames. Group same-colour rectangles
// within a drawing pass to keep the 2,048 cell preview lightweight.
export function render(draw,m,options){
  const parts=[];
  let fill='',path='';
  function flush(){
    if(path)parts.push(`<path fill="${fill}" d="${path}"/>`);
    path='';
  }
  const p={
    rect(x,y,w,h,c){
      if(c!==fill)flush();
      fill=c;
      path+='M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z';
    },
    dot(x,y,r,c){
      flush();parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`);
    },
    line(points,w,c){
      flush();parts.push(`<polyline fill="none" points="${points.map(([x,y])=>x+','+y).join(' ')}" stroke-width="${w}" stroke="${c}"/>`);
    },
    text(label,x,y,c,size,align){
      flush();
      const anchor=align==='center'?'middle':align==='right'?'end':'start';
      parts.push(`<text fill="${c}" x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}">${String(label).replaceAll('&','&amp;').replaceAll('<','&lt;')}</text>`);
    }
  };
  draw(p,m,options);
  flush();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" font-family="Arial,sans-serif" font-weight="bold" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</svg>`;
}
export async function followupPreviews(write){
  for(const [id,create,draw,n,opts] of [
    ['influence',influence,tracePlot,10,{seed:1,distance:63,mode:'full'}],
    ['traffic',traffic,trafficPlot,24,{a:'both',b:'both',delay:0,recovery:3}],
    ['clock',clock,clockPlot,128,{period:4,noise:'transfer',match:'time',denominator:512}]
  ]){
    const trial=await create(null);
    await trial.reset(opts);
    for(let t=0;t<n;t++)await trial.step();
    write('figures/'+id+'.svg',render(draw,trial,opts));
    trial.dispose();
  }
}
