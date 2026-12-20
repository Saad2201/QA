// Manual inspection only. No credentials, input, clicks, or automatic removals.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFileSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const jobs=JSON.parse(readFileSync('site/jobs.json','utf8')).jobs
const hosts=new Set([
 "firstadvantage.jazz.co",
 "job-boards.greenhouse.io",
 "omssoftware.com.au",
 "www.appinessworld.com",
 "intelligrow.co",
 "signzy.keka.com",
 "careers.triomics.com",
 "augustinnovate.com",
 "www.btqas.com",
 "atoz.amazon",
 "qktech.com",
 "www.theinterviews.ai",
 "zethic.com",
 "infrrd.bamboohr.com",
 "octalogic.tech",
 "www.accenture.com",
 "careers.payu.in",
 "www.careers-page.com",
 "amazon.jobs",
 "www.amazon.jobs",
 "careers.wipro.com",
 "jobs.lever.co",
 "northmatter.ai",
 "peoplexm.ai",
 "jobs.dayforcehcm.com",
 "jobs.ashbyhq.com",
 "job-boards.eu.greenhouse.io"
])
const pages=new Set()
for(const j of jobs){
 const u=new URL(j.url)
 if(j.stage==='closed'||u.protocol!=='https:'||!hosts.has(u.host)||u.username||u.password)continue
 if(u.host==='jobs.ashbyhq.com')u.pathname+='/application'
 if(['careers.triomics.com','www.careers-page.com','jobs.lever.co'].includes(u.host))u.pathname+='/apply'
 pages.add(u.href)
}
// Direct employer alternatives for jobs listed by intermediaries.
pages.add('https://duckcreek.wd1.myworkdayjobs.com/en-US/duckcreekcareers/job/QA-Tester-I_REQID55284-1')
pages.add('https://careers-qualitykiosk.peoplestrong.com/job/detail/R-0046124-01')
const clean=s=>s.replace(/<(script|style|svg|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
async function inspect(url){
 const key=new URL(url).hostname+' '+jobs.filter(j=>url.startsWith(j.url)).map(j=>j.id).join(',')
 try{
  const {stdout}=await promisify(execFile)('google-chrome',['--headless','--disable-gpu','--no-first-run','--disable-dev-shm-usage','--virtual-time-budget=10000','--user-data-dir='+mkdtempSync(join(tmpdir(),'job-')),'--dump-dom',url],{timeout:25000,maxBuffer:10000000})
  const body=clean(stdout)
  const fields=(stdout.match(/<input\b[^>]*type="(?:file|email)"/gi)||[]).length
  const signals=body.match(/.{0,30}(?:no longer|not (?:available|accepting|found)|(?:job|position|vacancy|listing) (?:is |has been )?(?:filled|closed|removed|expired|unavailable)|applications (?:closed|are closed)|job posting end|application deadline|submit application|apply (?:now|for this|to this)|upload (?:your )?(?:cv|resume)|\bnov(?:ember)?\b).{0,56}/gi)||[]
  console.log('CHECK',key,fields,body.slice(0,130),signals.slice(0,6).join(' / ').slice(0,360))
 }catch(e){console.log('CHECK',key,'unable to verify',e.name)}
}
const urls=[...pages]
for(let i=0;i<urls.length;i+=3)await Promise.all(urls.slice(i,i+3).map(inspect))
