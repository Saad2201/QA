import {clean,match,keys} from './match.mjs'
const names={Greenhouse:'job-boards.greenhouse.io',Ashby:'jobs.ashbyhq.com',Lever:'jobs.lever.co'}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
export function endpoint(source,slug,offset=0){
 if(!/^[a-z0-9_-]+$/i.test(slug))throw Error('Invalid board')
 switch(source){
 case 'Greenhouse':return 'https://boards-api.greenhouse.io/v1/boards/'+slug+'/jobs?content=true'
 case 'Ashby':return 'https://api.ashbyhq.com/posting-api/job-board/'+slug
 case 'Lever':return 'https://api.lever.co/v0/postings/'+slug+'?mode=json&limit=100&skip='+offset
 default:throw Error('Unknown provider')
 }
}
export function normalize(source,slug,company,j){
 const gh=source==='Greenhouse',ash=source==='Ashby'
 if(ash && j.isListed===false)return
 const code=String(j.id||'')
 if(!/^[a-zA-Z0-9_-]{3,80}$/.test(code))return
 const url=gh?j.absolute_url:ash?j.jobUrl:j.hostedUrl
 if(!url || !url.startsWith('https://') || url.length>500)return
 const title=clean(j.title||j.text).slice(0,170)
 if(!title)return
 const locs=gh?[j.location?.name]:ash?[j.location,...(j.secondaryLocations||[]).map(s=>s.location)]:j.categories?.allLocations||[j.categories?.location]
 const description=gh?j.content:ash?j.descriptionPlain:[j.descriptionPlain,...(j.lists||[]).map(s=>s.content),j.additionalPlain].join(' ')
 const item={id:[source,slug,code].join('-').toLowerCase(),company,title,source,url:url.split('?')[0],description:description||'',workplace:j.workplaceType||'',location:locs.filter(Boolean).join('; '),board:source+'/'+slug,code}
 if(ash&&/^\d{4}-\d\d-\d\dT/.test(j.publishedAt))item.published=j.publishedAt.slice(0,10)
 return item
}
// Check only canonical HTTPS posting routes on the three providers. Custom
// employer redirects require review, never fetch a destination sent by a JD.
export function trusted(j){
 const [provider,slug]=j.board.split('/')
 if(!Object.hasOwn(names,provider))return false
 const host=names[provider]
 const path=j.url.split('?')[0].toLowerCase().replace(/\/$/,'')
 let root='https://'+host+'/'+slug.toLowerCase()+'/'
 if(provider==='Greenhouse')return [root,root.replace('job-boards.','boards.'),root.replace('job-boards.','job-boards.eu.')].some(r=>path===r+'jobs/'+j.code.toLowerCase())
 return path===root+j.code.toLowerCase()
}
async function get(url){
 for(let attempt=0;attempt<2;attempt++){
  try{
   const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'QA-India-Listings/1.0 (public job board check)'}})
   if(attempt===0 && (r.status===429 || r.status>=500)){
    const delay=Number(r.headers.get('retry-after')||'2')
    if(delay>8||!Number.isFinite(delay))return r
    await r.body?.cancel()
    await sleep(Math.max(1200,delay*1000));continue
   }
   return r
  }catch(e){if(attempt)throw e;await sleep(1200)}
 }
}
export async function list(source,slug,company,request=get){
 const rows=[],seen=new Set()
 for(let offset=0;offset<10000;offset+=100){
  const r=await request(endpoint(source,slug,offset))
  if(!r.ok)throw Error('HTTP '+r.status)
  const data=await r.json()
  const list=source==='Lever'?data:data.jobs
  if(!Array.isArray(list))throw Error('Unexpected response')
  if(source==='Greenhouse'&&Number(data.meta?.total)>list.length)throw Error('Partial response')
  for(const j of list){
   const item=normalize(source,slug,company,j)
   if(!item)continue
   if(seen.has(item.id))throw Error('Repeated page')
   rows.push(item);seen.add(item.id)
  }
  if(source!=='Lever'||list.length<100){
   if(!rows.length)throw Error('No visible jobs')
   return rows
  }
 }
 throw Error('Pagination limit reached')
}
export async function probe(j,request=get){
 const unknown=reason=>{console.warn('Route not verified',j.id,reason);return 'unknown'}
 if(!trusted(j))return unknown('custom domain')
 try{
  const r=await request(j.url)
  if([404,410].includes(r.status))return 'gone'
  if(!r.ok || !r.headers.get('content-type')?.includes('text/html'))return unknown('HTTP '+r.status)
  const body=await r.text()
  const visible=clean(body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,''))
  if(body.length<150||/just a moment|access denied|no longer (?:available|accepting)|job (?:has been )?(?:closed|removed|not found)|position (?:has been )?filled|verify you are human|complete the captcha/i.test(visible))return unknown('blocked or possibly closed')
  // Ashby returns a client-rendered shell. Require the current public board
  // record with a complete job description in addition to the HTTP check.
  if(j.source!=='Ashby'&&!clean(body).toLowerCase().includes(j.title.toLowerCase().slice(0,18)))return unknown('title mismatch')
  return 'ok'
 }catch(e){return unknown(e.name)}
}
export async function merge(previous,results,now,probeRole=probe,reviewedAdded=0){
 const day=now.slice(0,10),jobs=previous.jobs.map(j=>({...j})),index=new Map()
 const bind=j=>keys(j).forEach(k=>index.set(k,j))
 jobs.forEach(bind)
 const report={attempted:results.length,ok:0,scanned:0,added:0,closed:0,unconfirmed:0,failed:[],rechecked:0}
 let rank=Math.max(0,...jobs.map(j=>j.rank))
 for(const result of results){
  if(result.error){report.failed.push(result.board);continue}
  report.ok++; report.scanned+=result.items.length
  const present=new Set(result.items.map(j=>j.code))
  for(const item of result.items){
   const prior=keys(item).map(k=>index.get(k)).find(Boolean)
   // Age-based review is separate from a provider closure. Re-reading the
   // same requisition must not put an archived job back into open results.
   if(prior?.stage==='archived')continue
   const fit=match(item)
   if(!fit && !prior)continue
   if(prior && prior.board && prior.board!==result.board)continue
   if(prior&&!prior.board&&!keys(prior).some(k=>!k.startsWith('name:')&&keys(item).includes(k)))continue
   if(prior && prior.board===result.board && prior.code!==item.code && present.has(prior.code))continue
   if(!trusted(item)||await probeRole(item)!=='ok'){
    console.log('Unconfirmed listing',item.id, trusted(item)?'provider link':'external careers page')
    report.unconfirmed++;continue
   }
   const {id,company,title,url,source,board,code,published}=item
   const attrs={url,source,board,code,checked:day,...(published?{published}:{})}
   if(prior){
    // Never replace a stable ID on re-listing. Preserve the first seen date.
    if(prior.url!==url)delete prior.formVerified
    Object.assign(prior,attrs)
    if(prior.auto&&!fit){
     prior.stage='check'
     prior.reason='Review required experience or automation skills'
    }else if(fit&&prior.auto){
     Object.assign(prior,fit,{title})
     delete prior.reason
    }
    else if(fit&&prior.archivedByFeed)prior.stage=fit.stage
    delete prior.archivedByFeed;delete prior.absentSince
    bind(prior);report.rechecked++;continue
   }
   const row={id,company,title,...attrs,...fit,auto:true,first:day,pay:'',rank:++rank}
   jobs.push(row);bind(row);report.added++
  }
  for(const old of jobs){
   if(old.board!==result.board||present.has(old.code)||['closed','archived'].includes(old.stage))continue
   if(!old.absentSince){old.absentSince=now;continue}
   if(Date.parse(now)-Date.parse(old.absentSince)<86400000)continue
   if(await probeRole(old)==='gone'){
    old.stage='closed';old.archivedByFeed=true;old.checked=day;report.closed++
   }else report.unconfirmed++
  }
 }
 // The November 2026 review requires a working application form. A live
 // listing alone cannot move a role from that batch back into open results.
 for(const job of jobs){
  if(!['active','move'].includes(job.stage))continue
  const date=job.posted||job.published
  if(!date?.startsWith('2026-11-')||(job.formVerified>=date&&job.formVerified<=day))continue
  job.stage='check'
  job.reason='November listing. Verify the application form before returning it to open jobs.'
 }
 if(!report.ok&&!reviewedAdded)throw Error('All feeds failed. Keeping the published snapshot.')
 return {version:1,updated:now,jobs,report}
}
