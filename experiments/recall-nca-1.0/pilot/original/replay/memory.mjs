// Use the published grid without any changes. This is a synthetic grid-level
// test of a 'likes' key, not a test of the application's consent or parser.
import {createGrid} from './grid.mjs';
import {strict as assert} from 'node:assert';
const names='Will Bill Maya Tess Luca Noor'.split(' '), colors='red blue green gold'.split(' ');
const out=[];
for(let a=0;a<6;a++)for(let b=0;b<6;b++)if(a!==b)
for(let c=0;c<4;c++)for(let d=0;d<4;d++)if((a+b+c+d)%4===0) {
  const g=createGrid();
  // First value becomes stale. Write the corrected value before sleep.
  g.teach(names[a],'likes',colors[(c+1)%4]);
  g.teach(names[b],'likes',colors[d]);
  g.teach(names[a],'likes',colors[c]);g.sleep();
  const h=createGrid();h.load(JSON.parse(JSON.stringify(g.save())));
  const entries=h.entries();
  assert.equal(entries.length,2);
  const context=entries.flatMap(e=>[names.indexOf(e.subject),10,6+colors.indexOf(e.value)]);
  assert.deepEqual(context,[a,10,c+6,b,10,d+6]);
  for (const q of [a,b]) out.push([...context,q,10,...Array(7).fill(-1),q===a?c:d]);
}
process.stdout.write(JSON.stringify(out));
