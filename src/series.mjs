import {study as selective} from '../experiments/minds/selective.mjs';
import {study as transplant} from '../experiments/minds/transplant.mjs';
import {study as distributed} from '../experiments/minds/distributed.mjs';
import {study as sleep} from '../experiments/minds/sleep.mjs';
import {study as adaptive} from '../experiments/minds/adaptive.mjs';
import {study as evolution} from '../experiments/life/evolution.mjs';
import {study as language} from '../experiments/life/language.mjs';
import {study as ecosystem} from '../experiments/life/ecosystem.mjs';
import {study as collective} from '../experiments/life/collective.mjs';
import {study as civilisation} from '../experiments/life/civilisation.mjs';
import {study as compression} from '../experiments/matter/compression.mjs';
import {study as worlds} from '../experiments/matter/worlds.mjs';
import {study as circuits} from '../experiments/matter/circuits.mjs';
import {study as morph} from '../experiments/matter/morph.mjs';
import {study as repair} from '../experiments/matter/repair.mjs';

export const collections=[
  ['minds','Memory & learning',[selective,transplant,distributed,sleep,adaptive]],
  ['life','Artificial life',[evolution,language,ecosystem,collective,civilisation]],
  ['matter','Visual computing',[compression,worlds,circuits,morph,repair]],
];
export const studies=collections.flatMap(([,topic,items])=>items);
export const series=studies.map(({id,title,description})=>[id,title,description]);
export function collectionFor(key){
  return collections.find(([,topic,items])=>items.some(s=>s.id===key))?.[0];
}
const byID=fn=>Object.fromEntries(studies.map((s,i)=>[s.id,fn(s,i)]));
export const labels=byID((s,i)=>[String(i+16),collections.find(c=>c[2].includes(s))[1],s.intro]);
export const metrics=byID(s=>s.metrics);
export const headlines=byID(s=>['Start','Result']);
export function controls(dropdown,buttons){
  return byID(s=>s.controls.map(([key,title,list])=>dropdown('set-'+key,title,list)).join('')+
    '<span class="trial-label">Jump to step</span>'+buttons('Jump to step',s.jumps.map(n=>['t'+n,n])));
}
