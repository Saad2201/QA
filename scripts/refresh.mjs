import {readFile,writeFile,rename} from 'node:fs/promises'
import {list,merge} from './fetch.mjs'
import {appendReviewed,readReviewed} from './reviewed.mjs'
const read=async path=>JSON.parse(await readFile(path,'utf8'))
const boards=await read('scripts/boards.json'),previous=await read('site/jobs.json')
const input=appendReviewed(previous,await readReviewed())
const reviewedAdded=input.jobs.length-previous.jobs.length
const queue=Object.entries(boards).flatMap(([s,companies])=>Object.entries(companies).map(([slug,company])=>[s,slug,company]))
// Distribute the load across providers. Keep at most one feed request per provider in flight.
const results=await Promise.all(Object.keys(boards).map(async provider=>{
 const out=[]
 for(const [s,slug,company] of queue.filter(x=>x[0]===provider)){
  const board=s+'/'+slug
  try{out.push({board,items:await list(s,slug,company)})}
  catch(e){console.warn('Unavailable:',board,e.message.slice(0,90));out.push({board,error:true})}
  await new Promise(r=>setTimeout(r,350))
 }
 return out
}))
const snapshot=await merge(input,results.flat(),new Date().toISOString(),undefined,reviewedAdded)
snapshot.report.reviewedAdded=reviewedAdded
snapshot.report.added+=reviewedAdded
if(snapshot.jobs.length<input.jobs.length || new Set(snapshot.jobs.map(j=>j.id)).size!==snapshot.jobs.length)throw Error('Lost rows or duplicate IDs')
for(const j of snapshot.jobs)if(!/^https:\/\/[^/]+\/.+/.test(j.url)||!j.company||!j.title||!j.id)throw Error('Invalid job')
await writeFile('site/jobs.tmp',JSON.stringify(snapshot,null,2)+'\n')
await rename('site/jobs.tmp','site/jobs.json')
console.log(JSON.stringify(snapshot.report))
