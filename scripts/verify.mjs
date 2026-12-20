// A clean Chrome profile loads the deployed public page. No saved user data.
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
const url='https://saad2201.github.io/QA/'
const local=JSON.parse(readFileSync('site/jobs.json','utf8'))
for(let attempt=1;attempt<=6;attempt++){
 try{
  const res=await fetch(url+'jobs.json?v='+Date.now(),{signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  const remote=await res.json()
  if(remote.updated!==local.updated||JSON.stringify(remote.jobs)!==JSON.stringify(local.jobs))throw Error('Waiting for latest data')
  const html=execFileSync('google-chrome',['--headless','--disable-gpu','--no-first-run','--disable-dev-shm-usage','--virtual-time-budget=15000','--dump-dom',url+'?v='+Date.now()],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:40000,maxBuffer:8000000})
  const cards=(html.match(/<article>/g)||[]).length
  const expected=remote.jobs.filter(j=>j.stage==='active').length
  if(!cards||cards!==expected)throw Error('Rendered '+cards+' cards, expected '+expected)
  console.log('Live Chrome check passed:',url,cards,'visible jobs,',remote.jobs.length,'total records')
  break
 }catch(error){
  console.warn('Site check',attempt,error.message.slice(0,180))
  if(attempt===6)throw Error('Could not verify the new site')
  await pause(10000)
 }
}
