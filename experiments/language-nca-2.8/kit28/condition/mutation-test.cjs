// A deliberately broken control demonstrates that the replay catches unconditional next-turn firing.
const {spawnSync}=require('node:child_process')
const ref=require('./reference.cjs')
if(require.main===module){
 const r=spawnSync(process.execPath,[require.resolve('./replay.cjs'),__filename],{encoding:'utf8'})
 const out=JSON.parse(r.stdout)
 if(r.status!==1||!out.falseFires||!out.failures.find(f=>f.scenario==='s04'&&f.turn==='t2'))
   throw Error('Replay failed to detect the tea-break error')
 console.log('Negative control rejected. The runner caught the false trigger on the tea turn.')
}else{
 module.exports={empty:ref.empty,step(state,t){
  const o=ref.step(state,t)
  if(state.rule?.status==='pending'&&t.role==='user')o.ask=true
  return o
 }}
}
