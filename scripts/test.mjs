import {match,geo,keys} from './match.mjs'
import {normalize,endpoint,merge,probe,list,trusted} from './fetch.mjs'
import {inView} from '../site/views.js'
import {appendReviewed,readReviewed} from './reviewed.mjs'
let n=0
function check(truth,label){if(!truth)throw Error(label);n++}
const desc='Manual testing of web applications and regression test cases with Postman and Jira. Write acceptance tests and track issues. '
const item={title:'QA Engineer',location:'Remote - India',description:desc+'2-4 years of professional testing experience.'}
check(match(item)?.match==='S','manual match')
for(const location of ['APAC','Worldwide','Remote','New York','US Remote','Indianapolis','Indiana','Remote - UK'])check(!match({...item,location}),'wrong location '+location)
check(geo('Bangalore, India','Hybrid').region==='B','hybrid')
check(geo('Mysore, India').region==='M','mysore')
check(geo('Pune, India').stage==='move','move')
check(geo('India','Remote').region==='R','India')
check(geo('Remote - US; Bengaluru, India').region==='B','remote scope')
for(const suffix of ['4+ years of QA experience','5 to 8 years of experience','Minimum 10 years QA','Develop automated test frameworks','Own the Playwright framework','Training fee required','Unpaid internship','Four years of QA experience','At least 4 yrs in manual testing'])check(!match({...item,description:desc+suffix}),suffix)
check(!match({...item,title:'QA Intern'}),'intern pay unknown')
check(match({...item,title:'QA Intern',description:desc+'Paid internship using Playwright'}),'paid internship')
check(!match({...item,title:'Senior QA Engineer'}),'seniority')
check(!match({...item,title:'Supplier Quality Engineer'}),'manufacturing')
check(!match({...item,title:'QA Analyst',description:desc+'Call monitoring and voice process.'}),'call centre')
const raw={id:4971,title:'QA Engineer',absolute_url:'https://job-boards.greenhouse.io/example/jobs/4971?ref=x',content:desc+'1 to 3 years in manual testing.',location:{name:'Bengaluru, India'},updated_at:'2026-10-10'}
const a=normalize('Greenhouse','example','Example',raw)
check(!a.published && trusted(a),'Greenhouse updated date is not posted')
check(!trusted({...a,url:'https://job-boards.greenhouse.io.evil.com/example/jobs/4971'}),'unsafe host')
const ash=normalize('Ashby','demo','Demo',{id:'abcd',title:'QA Analyst',jobUrl:'https://jobs.ashbyhq.com/demo/abcd',descriptionPlain:item.description,location:'India',workplaceType:'Remote',publishedAt:'2026-02-01T01:00:00Z'})
check(ash.published==='2026-02-01'&&trusted(ash)&&match(ash)?.region==='R','ashby')
check(!normalize('Ashby','demo','Demo',{isListed:false}),'unlisted')
const lever={id:'defg',text:'QA Analyst',categories:{location:'India'},workplaceType:'remote',descriptionPlain:desc,lists:[{content:'2+ years of QA experience'}],hostedUrl:'https://jobs.lever.co/test/defg'}
const l=normalize('Lever','test','Test',lever)
check(match(l)?.exp==='2+'&&trusted(l),'lever')
const pages=await list('Lever','test','Test',async url=>({ok:true,json:async()=>url.includes('skip=100')?[lever]:Array.from({length:100},(_,i)=>({...lever,id:'test'+i}))}))
check(pages.length===101,'pagination')
check(await probe(a,async()=>({status:503,ok:false}))==='unknown','transient')
const now='2026-12-19T10:00:00Z',tomorrow='2026-12-20T10:00:00Z',later='2026-12-21T10:00:00Z'
const feed=[{board:a.board,items:[a]}],ok=async()=>'ok',gone=async()=>'gone'
const seed=await merge({jobs:[]},feed,now,ok)
check(seed.report.added===1,'add')
const same=await merge(seed,feed,tomorrow,ok)
check(same.jobs.length===1&&same.jobs[0].first===now.slice(0,10),'stable ID')
const unverified=await merge({jobs:[]},feed,now,async()=>'unknown')
check(unverified.jobs.length===0,'link required')
let failed=false
try{await merge(seed,[{board:a.board,error:true}],now,ok)}catch{failed=true}
check(failed,'total failure')
const missing=[{board:a.board,items:[]}]
const absent=await merge(seed,missing,tomorrow,gone)
check(absent.jobs[0].stage==='active','single absence')
check((await merge(absent,missing,later,async()=>'unknown')).jobs[0].stage==='active','temporary failure')
const archived=await merge(absent,missing,later,gone)
check(archived.jobs[0].stage==='closed','confirmed gone')
const relisted=await merge(archived,feed,later,ok)
check(relisted.jobs[0].stage==='active'&&relisted.jobs[0].id===seed.jobs[0].id,'relist')
check(!match({...item,title:'SDET',description:desc+'Playwright. 3 to 5 years QA experience'}),'experienced SDET')
check(!match({...item,description:desc+'2–4 years of professional experience in QA automation for desktop software using Playwright'}),'professional automation')
check(!match({...item,description:desc+'3–4 years of experience in software testing. Hands-on Playwright.'}),'automation seniority')
check(match({...item,description:desc+'1-2 years Proficient in defect tracking tools.'})?.exp==='1–2','associate experience')
const out=await merge(seed,[{board:a.board,items:[{...a,description:desc+'7 years of experience'}]}],tomorrow,ok)
check(out.jobs[0].stage==='check'&&out.jobs[0].id===seed.jobs[0].id,'hold outdated match without erasing identity')
// Do not treat a fresh ATS read as confirmation of an older application form.
const older={...a,published:'2026-11-22'}
const novemberCheck=await merge({jobs:[]},[{board:a.board,items:[older]}],now,ok)
check(novemberCheck.jobs[0].stage==='check','hold November without form evidence')
const checkedForm={...novemberCheck.jobs[0],formVerified:'2026-12-19'}
const safe=await merge({jobs:[checkedForm]},[{board:a.board,items:[older]}],tomorrow,ok)
check(safe.jobs[0].stage==='active'&&safe.jobs[0].id===checkedForm.id,'confirmed older form with stable ID')
const oldPost={...seed.jobs[0],posted:'2026-11-01',published:'2026-12-10'}
const olderAgain=await merge({jobs:[oldPost]},feed,now,ok)
check(olderAgain.jobs[0].stage==='check','recent republication does not change original date')
const prevArchived={...oldPost,stage:'closed',auto:false}
check((await merge({jobs:[prevArchived]},feed,now,ok)).jobs[0].stage==='closed','retain manual closure on refresh')
const reviewedOld={...seed.jobs[0],stage:'archived',reason:'Older listing'}
const repeated=await merge({jobs:[reviewedOld]},feed,tomorrow,ok)
check(repeated.jobs.length===1&&repeated.jobs[0].stage==='archived','feed replay respects manual archive')
const outage=await merge({jobs:[reviewedOld]},missing,tomorrow,gone)
check(outage.jobs[0].stage==='archived'&&!outage.jobs[0].absentSince,'archive is not an employer closure')
// Existing application statuses must stay exclusive across feed changes.
const tabs=['active','best','stretch','saved','applied','move','check','closed','archived','hidden']
for(const [stage,fit,normal] of [
 ['active','S','active,best'],['active','G','active,best'],['active','T','active,stretch'],
 ['move','S','move'],['check','G','check'],['closed','T','closed'],['archived','G','archived']
]){
 const job={stage,match:fit}
 const views=status=>tabs.filter(view=>inView(job,view,status))
 for(const status of [2,3,4,5])check(views(status).join() === 'applied',stage+' application status '+status)
 check(views(6).join()==='hidden',stage+' NA')
 check(views(0).join()===normal,stage+' restored')
 check(views(1).filter(v=>v!=='saved').join()===normal&&views(1).includes('saved'),stage+' saved')
}
// Review batches are immutable public data. A replay cannot replace a prior role.
const sample={id:'example-qa',company:'Sample',title:'QA Analyst',region:'B',mode:'On-site',
 exp:'1–3',source:'Indeed',domain:'Software',tags:'manual',match:'G',stage:'active',
 url:'https://in.indeed.com/viewjob?jk=abc123',first:'2026-12-19',checked:'2026-12-19'}
const firstPass=appendReviewed(seed,[sample])
check(firstPass.jobs.length===2&&firstPass.jobs[1].rank===2&&seed.jobs.length===1,'append with rank')
const replay=appendReviewed(firstPass,[{...sample,title:'Changed'}, {...sample,id:'alias',url:'https://example.org/jobs/2'},
 {...sample,id:'mobile',title:'Test Engineer',url:'https://in.indeed.com/m/viewjob?jk=abc123'}])
check(JSON.stringify(firstPass)===JSON.stringify(replay),'stable ID, title and provider dedupe')
for(const change of [{notes:'test'},{status:'test'},{stage:'applied'},{url:'https://example.org/jobs?token=x'},
 {url:'https://example.org/jobs#private'},{checked:'2026-02-30'},{region:'O'}]){
 let rejected=false
 try{appendReviewed(seed,[{...sample,...change}])}catch{rejected=true}
 check(rejected,'invalid data must not pass review')
}
const fallback=await merge(firstPass,[{board:'offline',error:true}],now,ok,1)
check(!fallback.report.ok&&fallback.jobs.length===2,'retain prior jobs and publish reviewed additions during outage')
const batches=await readReviewed()
const combined=appendReviewed({jobs:[]},batches)
check(combined.jobs.length===batches.length,'no duplicates across review batches')
check(appendReviewed(combined,batches).jobs.length===batches.length,'batch replay')
console.log(n+' checks passed')
