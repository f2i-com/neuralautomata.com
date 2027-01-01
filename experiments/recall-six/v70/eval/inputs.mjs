// Optional preflight. Build the set of requests before seeing candidate outputs.
import {resolve} from 'node:path';
import {route} from '../../v64/eval/engine.mjs';
import {lines,jsonl} from '../../eval/io.mjs';
import * as reader from '../../v69/review.mjs';

const [archive,out]=process.argv.slice(2);
const requests=[];
for(const suite of ['legacy','routed','fresh','reserved','held','contrast','diversity','social69','matched','live']){
 const file=suite==='legacy'?resolve(archive,'release',suite,'candidate.jsonl'):resolve(archive,'review',suite+'.jsonl');
 for(const {key,family,ids,question,supplied} of lines(file))requests.push({suite,key,family,ids,question,supplied});
}
for(const t of lines(resolve(out,'reserved.jsonl'))){
 const {ids}=(await route(reader,t.question,t.history)).turn;
 requests.push({suite:'sustained',key:t.group+'-'+t.side,family:t.family,ids,question:t.question,supplied:t.history});
}
jsonl(resolve(out,'preflight.jsonl'),requests);
