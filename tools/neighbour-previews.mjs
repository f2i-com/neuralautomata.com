import {snow} from '../experiments/snow/index.mjs';
import {vote} from '../experiments/vote/index.mjs';
import {sync} from '../experiments/sync/index.mjs';
import {png} from './previews.mjs';
import {crystals,ballots,lights} from '../src/neighbour-pixels.mjs';
export async function newPreviews(write){
  const a=await snow(),b=await snow(),v=await vote(),s=await sync();
  b.reset({extra:true});
  for(let i=0;i<40;i++){await a.step();await b.step()}
  for(let i=0;i<18;i++)await v.step();
  for(let i=0;i<39;i++)await s.step();
  write('figures/snow.png',png(...crystals(a,b)));
  write('figures/vote.png',png(...ballots(v)));
  write('figures/sync.png',png(...lights(s)));
  for(const m of [a,b,v,s])m.dispose();
}
