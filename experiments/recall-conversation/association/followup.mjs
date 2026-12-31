// New combinations locked after fixing the refusal policy. This is a
// separate surface-form check. Labels and single words can be familiar.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {suite} from './cases.mjs';
import {tokens} from './tokens.mjs';
import {match,rank} from './rank.mjs';

const positives=[
 ['instruments played','instrument','sport'],
 ['musical instruments played','instrument','hobby'],
 ['sports activity','sport','instrument'],
 ['sporting game','sport','hobby'],
 ['personal adviser','mentor','coach'],
 ['academic guide','mentor','coach'],
 ['athletic coaching','coach','mentor'],
 ['team trainer','coach','mentor'],
 ['residence town','city','birthplace'],
 ['home locality','city','country'],
 ['employment position','job','employer'],
 ['work profession','job','company'],
 ['employing firm','employer','job'],
 ['current organisation','workplace','occupation'],
 ['first tongue','language','pet'],
 ['primary spoken language','language','hobby'],
 ['spare time hobby','hobby','job'],
 ['recreation activity','hobby','sport'],
 ['close buddy','friend','mentor'],
 ['closest companion','friend','pet'],
 ['preferred colour choice','favourite colour','preference'],
 ['drink of choice','beverage','food'],
 ['favourite reading','book','hobby'],
 ['preferred vehicle','car','job']
];
const controls=[
 ['work','profession','company'],
 ['play','instrument','games'],
 ['instructor','mentor','advisor'],
 ['buddy','pal','mate'],
 ['country of work','country','workplace'],
 ['city of study','city','school'],
 ['vehicle age','vehicle','age'],
 ['job start time','job','workplace'],
 ['animal birthday','pet','birthday'],
 ['brother’s favourite dish at work','food','occupation'],
 ['competition level','sport','coach'],
 ['place of retirement','city','job']
];
const cases=[...positives,...controls];
const digest=createHash('sha256').update(JSON.stringify(cases)).digest('hex');
const data=JSON.parse(readFileSync(new URL('./phrases.json',import.meta.url),'utf8'));
const forms=new Set([...data.groups.flat(),...data.mixed.map(x=>x[0]),...data.distractors.flat()]
  .map(s=>tokens(s).join(' ')));
for(const {q} of suite())forms.add(tokens(q,true).join(' '));
for(const [q] of positives)assert(!forms.has(tokens(q,true).join(' ')),q);
console.log(digest);
assert.equal(digest,'aa7e6f218ab8de4c2c7b3bde76564728700fe38ed0c790924fcdfa631c6c4175');
if(process.argv.includes('--lock'))process.exit(0);
const rows=cases.map(([q,a,b],i)=>{
  const labels=i%2===0?[b,a]:[a,b];
  const expected=i<positives.length?a:null;
  const got=match(q,labels);
  return {q,labels,expected,got,scores:rank(q,labels).map(x=>Number(x.score.toFixed(5)))};
});
function summary(rows){
  return {n:rows.length,correct:rows.filter(r=>r.got===r.expected).length,
    wrong:rows.filter(r=>r.got&&r.got!==r.expected).length,
    misses:rows.filter(r=>!r.got&&r.expected).length};
}
const report={digest,positive:summary(rows.filter(r=>r.expected)),
  control:summary(rows.filter(r=>!r.expected)),rows};
console.log(report.positive,report.control);
console.table(rows.filter(r=>r.got!==r.expected));
const file=new URL('./followup.json',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(report,JSON.parse(readFileSync(file,'utf8')));
