// Application status is private and takes priority over the public listing stage.
export function inView(job,view,status){
 if(status===6)return view==='hidden'
 if(status>=2 && status<=5)return view==='applied'
 if(view==='hidden'||view==='applied')return false
 if(view==='saved')return status===1
 if(view==='best')return job.stage==='active' && job.match!=='T'
 if(view==='stretch')return job.stage==='active' && job.match==='T'
 return job.stage===view
}
