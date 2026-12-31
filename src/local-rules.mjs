export const rules=[
  ['copy','Stamp echo','Draw a tiny picture. Can one rule turn a cloud of pixels into eight exact copies in a single step?'],
  ['sort','Sorting waves','Each bar can swap with one neighbour. Can the shortest bar find its way to the front?'],
  ['chase','Colour chase','Three colours chase one another. When do the shapes stand still even as every cell changes?']
];
export const labels={
  copy:['13','A learned counting rule','Tap the small grid to draw. A pixel lights up when an odd number of its neighbours are lit. Watch what happens between steps 15 and 16.'],
  sort:['14','A learned comparison','Each pair tries to put the shorter bar first. Change partners each step, or put a wall in the middle. Can the row still sort itself?'],
  chase:['15','A cyclic rule','Mint turns gold, gold turns violet, violet turns mint. A cell changes when enough neighbours have the next colour. Try changing how many it takes.']
};
export const headlines={copy:['Your stamp','Copies'],sort:['Bar heights','Steps ↓'],chase:['Start','Now']};
export const metrics={
  copy:['Stamp pixels','Matching copies','Pixels off target'],
  sort:['Pairs out of order','Swaps made','First sorted'],
  chase:['Cells changing','Edges changing','Colours left']
};
export const jumps={copy:[1,8,15,16,31,32],sort:[1,8,16,32,64],chase:[1,16,48,96]};
export function controls(dropdown,buttons){
  const seek=id=>'<span class="trial-label">Jump to step</span>'+buttons('Jump to step',jumps[id].map(n=>['t'+n,n]));
  const seeds=Array.from({length:32},(_,i)=>[i+1,'Set '+(i+1)]);
  const stamp=Array.from({length:49},(_,i)=>'<button type="button" id="pixel'+i+'" aria-pressed="false" aria-label="Row '+(1+Math.floor(i/7))+', column '+(i%7+1)+'"></button>').join('');
  return {
    copy:'<div class="stamp-editor"><div class="stamp-pixels" role="group" aria-label="Draw your stamp">'+stamp+'</div>'+
      buttons('Stamp design',[['heart','Heart'],['boat','Boat'],['rocket','Rocket'],['clearstamp','Clear']])+'</div>'+
      dropdown('sides','Count',[['8','All 8 neighbours'],['4','4 direct neighbours']])+seek('copy'),
    sort:dropdown('size','Bars',[32,16,64].map(n=>[n,n]))+
      dropdown('order','Start',[['shuffle','Shuffled'],['reverse','Backwards'],['near','Smallest last']])+
      dropdown('seed','Shuffle',seeds)+
      dropdown('mode','Partners',[['alternate','Take turns'],['cut','Centre wall'],['fixed','Same pairs']])+
      dropdown('values','Compare',[['centred','Relative heights'],['raw','Raw numbers']])+seek('sort'),
    chase:dropdown('start','Start',[['pinwheel','Three slices'],['random','Random'],['pair','Two colours']])+
      dropdown('seed','Random grid',seeds)+
      '<span class="trial-label">Neighbours needed to change</span>'+buttons('Neighbours needed',[2,3,4].map(n=>['need'+n,n]))+seek('chase')
  };
}
