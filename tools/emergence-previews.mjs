import {png} from './previews.mjs';
import {inkPixels,jamPixels,pilePixels} from '../src/emergence-pixels.mjs';
import {jam} from '../experiments/jam/index.mjs';
import {ink} from '../experiments/ink/index.mjs';
import {pile} from '../experiments/pile/index.mjs';

export async function emergencePreviews(write){
  const a=await ink(),b=await ink(),road=await jam(),sand=await pile();
  b.reset({bias:-15});
  for(let i=0;i<16;i++){await a.step();await b.step()}
  for(let i=0;i<100;i++)await road.step();
  while(!sand.done)await sand.step();
  write('figures/ink.png',png(...inkPixels(a.cells,b.cells)));
  write('figures/jam.png',png(...jamPixels(road)));
  write('figures/pile.png',png(...pilePixels(sand)));
  for(const model of [a,b,road,sand])model.dispose();
}
