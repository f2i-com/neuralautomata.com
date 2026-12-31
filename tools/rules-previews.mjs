import {copy} from '../experiments/copy/index.mjs';
import {sort} from '../experiments/sort/index.mjs';
import {chase} from '../experiments/chase/index.mjs';
import {png} from './previews.mjs';
import {stamps,bars,waves} from '../src/rules-pixels.mjs';
export async function rulesPreviews(write){
  for(const [id,create,draw,step] of [['copy',copy,stamps,32],['sort',sort,bars,26],['chase',chase,waves,96]]){
    const m=await create();
    while(m.tick<step)await m.step();
    write('figures/'+id+'.png',png(...draw(m)));
    m.dispose();
  }
}
