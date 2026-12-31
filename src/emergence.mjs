export const experiments=[
  ['ink','Living ink','Grow stripes and spots from the same noise. How much does a cell need to see to make a pattern?'],
  ['jam','Ghost jams','A car only moves forwards. Follow one as a jam travels backwards around the road.'],
  ['pile','Sand symmetry','Let two identical piles spill in different orders. Will every grain count agree once they settle?']
];
export const labels={
  ink:['07','Local inhibition','Both grids start with the same speckles. Raise the ink bias to fill more cells on the right. Lower it to break the stripes into spots.'],
  jam:['08','Learned traffic rule','Each row is one moment on a circular road. Follow the gold car down the page. It can only wait or go right. Which way does the pink queue move?'],
  pile:['09','Order of updates','Four grains make a cell spill one to each neighbour. The left lets every cell spill. The right takes turns like black and white squares on a chessboard.']
};
export const headlines={
  ink:['Neutral bias','Test bias'],jam:['Position →','Time ↓'],pile:['Parallel','Checkerboard']
};
export const metrics={
  ink:['Left coverage','Right coverage','Ink islands'],
  jam:['Ready to move','Waiting','Tracked car'],
  pile:['Left spills','Right spills','Different cells']
};
export function controls(dropdown,buttons){
  const slider=(id,title,min,max,n)=>`<div class="slider"><label for="${id}">${title} <output for="${id}" id="${id}-value">${n}</output></label><input type="range" id="${id}" min="${min}" max="${max}" value="${n}"></div>`;
  const choose=(title,list)=>`<span class="trial-label">${title}</span>`+buttons(title,list);
  const jump=values=>choose('Jump to step',values.map(i=>['at'+i,i]));
  return {
    ink:`${dropdown('reference','Left panel',[['zero','Neutral bias'],['fixed','Fixed 50%'],['noise','Initial noise']])}
      ${slider('bias','Ink bias',-20,20,-15)}
      ${buttons('Bias presets',[['spots','Spots'],['stripes','Stripes'],['holes','Holes']])}
      ${jump([1,4,8,16])}
      <div class="trial-actions"><button type="button" id="newseed">New noise</button><button type="button" id="first">First seed</button></div>`,
    jam:`${dropdown('start','Initial spacing',[['packed','One queue'],['even','Even'],['random','Random']])}
      ${slider('cars','Cars on 100 sites',1,99,65)}
      ${buttons('Road occupancy',[['light','35 cars'],['peak','50 cars'],['heavy','65 cars']])}
      ${jump([1,20,50,100])}
      ${dropdown('view','Colour by',[['motion','Can move'],['gaps','Open spaces']])}`,
    pile:`${dropdown('layout','Pour onto',[['patch','One patch'],['twins','Two patches'],['point','One cell']])}
      ${dropdown('grains','Add grains',[[2048,'2,048'],[512,'512'],[1024,'1,024'],[4096,'4,096']])}
      ${dropdown('base','Starting layer',[[0,'Empty'],[1,'1 per cell'],[2,'2 per cell']])}
      ${choose('Jump to round',[['at1','1'],['at32','32'],['at226','226'],['finish','Settle']])}
      ${dropdown('view','Show',[['height','Grain count'],['diff','Differences'],['work','Topplings']])}
      <div class="trial-actions"><button type="button" id="split">Biggest split</button><button type="button" id="original">First example</button></div>`
  };
}
