import {readdir,readFile} from 'node:fs/promises'
import {keys} from './match.mjs'

// Public listing data only. Never spread an unchecked object into the site.
const required='id company title region mode exp source domain tags match stage url first checked'.split(' ')
const allowed=new Set([...required,'pay','posted','published','reason'])
function validate(job){
 if(!job||typeof job!=='object'||required.some(k=>!Object.hasOwn(job,k)||!job[k])||
   Object.entries(job).some(([k,v])=>!allowed.has(k)||typeof v!=='string'||v.length>500||/[\r\n]|[\w.+-]+@[\w.-]+\.\w+/.test(v)))
   throw Error('Invalid public listing fields')
 if(!/^[a-z0-9][a-z0-9_-]{2,119}$/.test(job.id)||!/[a-z]/.test(job.id)||!/^[SGT]$/.test(job.match)||
   !/^[RBMKOU]$/.test(job.region)||!['active','move','check'].includes(job.stage)||
   (job.stage==='move'&&job.region!=='O')||(job.stage==='active'&&'OU'.includes(job.region))||
   (job.stage==='check'&&!job.reason))throw Error('Check listing ID, category and geography')
 for(const k of ['first','checked','posted','published']){
   const date=job[k]
   if(date!==undefined&&(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
     new Date(date).toISOString().slice(0,10)!==date))throw Error('Invalid listing date')
 }
 const u=new URL(job.url)
 if(u.protocol!=='https:'||u.username||u.password||u.hash||u.pathname==='/'||
   /(^|\.)(chatgpt\.com|localhost)$/.test(u.hostname)||
   [...u.searchParams].some(([k,v])=>!/^(jk|jobid|job_id|jid|gh_jid|reqid|requisitionid|jobcode|job|id)$/i.test(k)||!/^[\w.-]+$/.test(v)))
   throw Error('Use a public role URL without tracking parameters')
}
function identity(job){
 const url=new URL(job.url),ids=keys(job)
 const host=url.hostname.toLowerCase()
 if(host.endsWith('.indeed.com')&&url.searchParams.has('jk'))ids.push('indeed:'+url.searchParams.get('jk'))
 const ref=host.endsWith('.linkedin.com')&&url.pathname.match(/(?:-|\/)(\d{7,})\/?$/)
 if(ref)ids.push('linkedin:'+ref[1])
 if(host.endsWith('.shine.com')&&/\/\d+\/?$/.test(url.pathname))ids.push('shine:'+url.pathname.split('/').filter(Boolean).pop())
 return ids
}
export function appendReviewed(previous,rows){
 const jobs=[...previous.jobs],seen=new Set(jobs.flatMap(identity))
 let rank=Math.max(0,...jobs.map(j=>j.rank))
 for(const job of rows){
   validate(job)
   const ids=identity(job)
   if(ids.some(k=>seen.has(k)))continue
   ids.forEach(k=>seen.add(k))
   jobs.push({...job,rank:++rank})
 }
 return {...previous,jobs}
}
export async function readReviewed(){
 const dir=new URL('./reviewed/',import.meta.url),rows=[]
 for(const name of (await readdir(dir)).sort()){
   if(!name.endsWith('.json'))continue
   if(!/^\d{4}-\d\d-\d\d-\d{4}(-[a-z0-9]+)?\.json$/.test(name))throw Error('Unexpected batch name')
   const batch=JSON.parse(await readFile(new URL(name,dir),'utf8'))
   if(!Array.isArray(batch))throw Error('Expected a listing array')
   rows.push(...batch)
 }
 return rows
}
