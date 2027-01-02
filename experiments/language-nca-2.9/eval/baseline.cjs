// The 2.8 evaluator lives in its own process to exclude shared global bindings.
const {respond}=require('../frozen/runtime.cjs'),fs=require('node:fs');
const sorted=JSON.parse(fs.readFileSync(0,'utf8'));
const answers=sorted.map(({phrase,primary,message})=>{
 const s={profile:ChatProfiles.presets[0],lessons:[{phrase,primary,id:'one'}],history:[],memories:[],patterns:[]};
 const a=respond(s,{message});
 return {used:a.plan.adapter?.used===true,text:a.text};
});
process.stdout.write(JSON.stringify(answers));
