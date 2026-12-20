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
// Known direct employer routes for jobs that also appear on other boards.
// Check the employer response even if an aggregator still advertises the job.
const alternatives={
 'Duck Creek':'https://duckcreek.wd1.myworkdayjobs.com/en-US/duckcreekcareers/job/QA-Tester-I_REQID55284-1',
 'QualityKiosk':'https://careers-qualitykiosk.peoplestrong.com/job/detail/R-0046124-01',
 'Siemens':'https://jobs.sw.siemens.com/bangalore-ind/software-test-engineer/1A1EFA1D37AB4EE5A93F241CD17F8B06/job/',
 'PayU portal':'https://careers.payu.in/talentcommunity/apply/54431280/?locale=en_GB',
 'ECI alternate':'https://jobs.dayforcehcm.com/en-US/eci/candidateportal/jobs/841',
 'Mindera':'https://apply.workable.com/minderacraft/j/70ECA0615A/apply/',
 'Accenture portal':'https://mycareer.accenture.com/?JRID=ATCI-5707337-S2065937&source=careers',
 'Daemon Ventures':'https://docs.google.com/forms/d/e/1FAIpQLSfiuw46fmKgdxHJgrheYJi9R2xDVFvvzQNnnvL2vzJSCUA3_Q/viewform',
 'Amazon Chennai':'https://www.amazon.jobs/en/jobs/10607022/device-associate-mmpt',
 'Amazon Bengaluru':'https://atoz.amazon/en-us/jobs/job/10466461',
 'Meraki original':'https://jobs.ashbyhq.com/Meraki-Labs/16725a61-c680-4f1c-8785-44b1bde6a6d7',
 'CUBE original':'https://jobs.ashbyhq.com/CUBE/e2d3fa95-2e57-4696-8a0f-5e6739a0b0eb'
}
if(process.argv.includes('--alternatives'))pages.clear()
for(const url of Object.values(alternatives))pages.add(url)
const clean=s=>s.replace(/<(script|style|svg|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
async function inspect(url){
 const key=Object.keys(alternatives).find(k=>alternatives[k]===url)||new URL(url).hostname+' '+jobs.filter(j=>url.startsWith(j.url)).map(j=>j.id).join(',')
 try{
  const {stdout}=await promisify(execFile)('google-chrome',['--headless','--disable-gpu','--no-first-run','--disable-dev-shm-usage','--virtual-time-budget=10000','--user-data-dir='+mkdtempSync(join(tmpdir(),'job-')),'--dump-dom',url],{timeout:25000,maxBuffer:10000000})
  const body=clean(stdout)
  const fields=(stdout.match(/<input\b[^>]*type="(?:file|email)"/gi)||[]).length
  const title=clean(stdout.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'').slice(0,95)
  const unavailable=body.match(/no longer (?:accepting|available|takes)|not (?:available|accepting|found)|(?:job|role|position|vacancy|listing) (?:is |has |has been )?(?:filled|closed|removed|expired|unavailable)|applications (?:closed|are closed)|no such job|this posting is no longer|not taking responses/i)?.[0]
  const apply=body.match(/\b(?:submit (?:my )?application|apply (?:now|for this|to this)|upload (?:your )?(?:cv|resume)|apply|submit)\b/i)?.[0]
  const gated=/sign in to apply|log in to|login to|create an account|verification successful|security check|just a moment|access denied/i.test(body)
  const dates=[...stdout.matchAll(/"(datePosted|validThrough)"\s*:\s*"(\d{4}-\d\d-\d\d)/g)].map(m=>m[1]+' '+m[2]).slice(0,2)
  const required=(stdout.match(/<(?:input|textarea|select)\b[^>]*(?:required|aria-required="true")/gi)||[]).length
  console.log('CHECK',key,JSON.stringify({title,unavailable,fields,required,apply,gated,dates,length:body.length}))
 }catch(e){console.log('CHECK',key,'unable to verify',e.name)}
}
const urls=[...pages]
for(let i=0;i<urls.length;i+=3)await Promise.all(urls.slice(i,i+3).map(inspect))
