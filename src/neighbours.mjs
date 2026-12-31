export const neighbours=[
  ['snow','Snow stars','Grow a crystal from one frozen cell. How much can one extra seed change the shape?'],
  ['sync','Fireflies','Help 144 little clocks find the same beat. What happens when only one pair can talk across a wall?'],
  ['vote','Local vote','Give two grids the same mistakes. Can three votes repair a patch that five votes leave behind?']
];
export const labels={
  snow:['10','Crystal growth','One frozen dot starts the left crystal. The right starts with two. Change how many icy neighbours it takes to freeze a cell.'],
  sync:['11','Finding a rhythm','Each light has a four-beat clock. A light ahead of a neighbour can wait one beat. Can all 144 agree without a leader?'],
  vote:['12','Repair by voting','Pink squares are errors. Each cell copies the majority around it. The left uses five votes and the right uses just three.']
};
export const headlines={snow:['Original lace','Your crystal'],sync:['Clock colours','Agreement over time'],vote:['Five votes','Three votes']};
export const metrics={
  snow:['Original ice','Your ice','Different cells'],
  sync:['Same beat','Waiting now','First in sync'],
  vote:['Starting errors','Five votes','Three votes']
};
export function controls(dropdown,buttons,toggle){
  const jump=values=>'<span class="trial-label">Jump to step</span>'+buttons('Jump to step',values.map(n=>['t'+n,n]));
  return {
    snow:`${dropdown('growth','Freeze with',[['lace','1 · Lace'],['star','1 or 3 · Star'],['solid','1 or 2 · Solid']])}
      ${toggle('extra','Start with two seeds',true)}
      ${toggle('diff','Mark different cells in gold')}
      ${jump([1,10,20,40])}`,
    sync:`${dropdown('links','Connections',[['grid','All neighbours'],['wall','Closed wall'],['gate','One opening'],['off','None']])}
      ${dropdown('seed','Starting clocks',Array.from({length:32},(_,i)=>[i+1,'Set '+(i+1)]))}
      ${jump([1,16,48,68,160])}`,
    vote:`${dropdown('shape','Damage shape',[['square','Square'],['band','Band'],['cut','Cut band'],['scatter','Scattered']])}
      ${dropdown('side','Errors at start',[18,12,24].map(n=>[n,n*n]))}
      ${jump([1,18,35,64])}
      <div class="trial-actions"><button type="button" id="scatter">Scatter again</button></div>`
  };
}
