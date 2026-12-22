import {inView} from './views.js'
const $=id=>document.getElementById(id)
const el=(type,value='',cls='')=>{const node=document.createElement(type);node.textContent=value;if(cls)node.className=cls;return node}
const places={R:'Remote India',B:'Bengaluru',M:'Mysuru',K:'Karnataka',O:'Relocation',U:'Check location'}
const ratings={S:'Strong match',G:'Good match',T:'Stretch'}
const statuses=['Not applied','Saved','Applied','Interview','Offer','Rejected','NA']
const tabs={active:'All jobs',best:'Strong & good',stretch:'Stretch',saved:'Saved',applied:'Applied',move:'Relocation',check:'Needs verification',closed:'Closed',archived:'Archived',hidden:'NA'}
let jobs=[],view='active',records={},secret=null,editing=null,pending=null,loaded='',refreshing=false
const record=j=>Object.hasOwn(records,j.id)?records[j.id]:{s:0,n:'',log:[]}
const statusOf=j=>record(j).s
const belongs=(j,v)=>inView(j,v,statusOf(j))
function hasTracker(){
 try{return localStorage.getItem(storageKey)!==null}catch{return false}
}
function when(s,time=false){
 if(!s)return ''
 const d=new Date(s)
 return isNaN(d)?'':d.toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata',...(time?{hour:'2-digit',minute:'2-digit',hour12:false}:{})})+(time?' IST':'')
}
function card(j){
 const a=el('article'),top=el('div','','row'),info=el('div'),actions=el('div','','actions'),chips=el('div','','tags')
 const loc=[places[j.region],j.mode].filter(t=>t&&!/^not stated$/i.test(t))
 if(j.mode?.toLowerCase().includes(places[j.region].toLowerCase()) || (j.region==='R' && /remote/i.test(j.mode) && /India/i.test(j.mode)))loc.shift()
 const exp=/^\d/.test(j.exp)?j.exp+' yr':j.exp
 info.append(el('div',j.company,'company'),el('h2',j.title),el('p',[loc.join(' · '),exp==='Not stated'?'Experience unspecified':exp,j.pay].filter(Boolean).join('   •   '),'sub'))
 const edit=el('button',statusOf(j)?statuses[statusOf(j)]:'Track')
 edit.onclick=()=>openEditor(j)
 const link=el('a','View job ↗','primary')
 link.href=j.url;link.target='_blank';link.rel='noopener noreferrer'
 actions.append(edit,link)
 top.append(info,actions)
 const fresh=Date.now()-Date.parse(j.first+'T00:00:00+05:30')
 if(['active','move'].includes(j.stage)&&fresh>=0&&fresh<48*3600e3)chips.append(el('span','Newly found','tag new'))
 if(j.stage==='active')chips.append(el('span',ratings[j.match],'tag '+j.match))
 else chips.append(el('span',tabs[j.stage],'tag T'))
 for(const tag of new Set([j.domain,...j.tags.split(' ')]))if(tag)chips.append(el('span',tag[0].toUpperCase()+tag.slice(1),'tag'))
 const dates=[j.source,j.posted?'Posted '+when(j.posted):j.published?'Last published '+when(j.published):'', 'First seen '+when(j.first),j.checked?'Checked '+when(j.checked):'']
 if(j.reason)dates.push(j.reason)
 if(j.absentSince)dates.push('Listing missing from latest feed • recheck pending')
 if(Date.now()-Date.parse(j.checked)>30*86400000)dates.push('Older link • confirm availability')
 a.append(top,chips,el('small',dates.filter(Boolean).join('   ·   ')))
 return a
}
function render(){
 const active=jobs.filter(j=>belongs(j,'active'))
 $('stats').replaceChildren(...[['Open positions',active.length],['Strong & good',active.filter(j=>j.match!=='T').length],['Remote India',active.filter(j=>j.region==='R').length],['In Karnataka',active.filter(j=>'BMK'.includes(j.region)).length]].map(([name,n])=>{const box=el('div','','stat');box.append(el('b',String(n)),name);return box}))
 const locked=!secret&&hasTracker()
 $('lock').textContent=secret?'Tracker unlocked':locked?'Unlock tracker':'Private tracker'
 $('views').replaceChildren(...Object.entries(tabs).map(([key,label])=>{
  const hidden=!secret&&['applied','saved','hidden'].includes(key)
  const b=el('button',label+(hidden?'': ' '+jobs.filter(j=>belongs(j,key)).length))
  b.setAttribute('aria-pressed',String(view===key))
  b.onclick=()=>{if(hidden){pending=key;return openVault()}view=key;reset()}
  return b
 }))
 const query=$('search').value.toLowerCase().trim().split(/\s+/),sort=$('order').value
 const shown=jobs.filter(j=>belongs(j,view)&&(!$('area').value||$('area').value===j.region)&&(!$('role').value||j.tags.toLowerCase().split(' ').includes($('role').value.toLowerCase()))&&query.every(q=>[j.title,j.company,j.domain,j.tags,j.mode,j.exp,places[j.region],j.source].join(' ').toLowerCase().includes(q)))
 const score=j=>({R:0,B:1,M:2,K:3}[j.region]??4)
 const byFit=j=>'SGT'.indexOf(j.match)
 shown.sort((a,b)=>(sort==='new'?b.first.localeCompare(a.first):sort==='remote'?score(a)-score(b):byFit(a)-byFit(b))||score(a)-score(b)||b.first.localeCompare(a.first)||a.rank-b.rank)
 $('count').textContent=shown.length+' '+(shown.length===1?'role':'roles')+(secret?' · private tracker on':locked?' · Unlock tracker to hide applied and NA jobs':' · public listings')
 $('list').replaceChildren(...(shown.length?shown.map(card):[el('p','No jobs in this view. Try another tab or clear the filters.','empty')]))
}
function reset(){for(const id of ['search','area','role'])$(id).value='';render()}
$('reset').onclick=reset
for(const id of ['search','area','role','order'])$(id).oninput=render
async function refresh(manual=false){
 if(refreshing)return
 refreshing=true;$('reload').disabled=true
 try{
  const res=await fetch('./jobs.json',{cache:'no-store'})
  if(!res.ok)throw Error()
  const data=await res.json(),r=data.report
  if(data.version!==1||!data.jobs?.length||data.jobs.some(j=>!/^https:\/\/[^/]+\//i.test(j.url)||!Object.hasOwn(places,j.region)||!Object.hasOwn(ratings,j.match)||!j.id||!j.title||!j.company||typeof j.tags!=='string'))throw Error()
  const same=loaded===data.updated
  jobs=data.jobs;loaded=data.updated
  $('sync').textContent=r?'Last refresh '+when(loaded,true)+' · '+r.ok+' of '+r.attempted+' feeds read · '+r.added+' added in refresh · '+r.closed+' closed by feeds':'Initial listings · awaiting first scheduled refresh'
  $('report').textContent=(r?r.scanned+' employer postings scanned. '+r.rechecked+' existing roles rechecked. '+r.unconfirmed+' routes unconfirmed. '+(r.failed.length?'Unavailable or empty feeds: '+r.failed.join(', ')+'. ':''):'')+'The scheduled search checks supported employer feeds every six hours. Other links retain their individual check dates. “Check for updates” loads the most recent published list.'
  $('message').textContent=manual?(same?'You have the latest published list.':'Updated listings loaded.'):''
  render()
 }catch{$('message').textContent='Could not load updates. '+(jobs.length?'Showing the previous list.':'Please retry.');if(!jobs.length)$('sync').textContent='Feed unavailable'}
 finally{refreshing=false;$('reload').disabled=false}
}
$('reload').onclick=()=>refresh(true)
setInterval(()=>{if(!document.hidden)refresh()},900000)

// Only encrypted records leave memory. No key, passphrase or private tracker
// payload is sent to the feed, the repository or an application site.
const storageKey='qa-india:tracker:v1:'+location.pathname.replace(/index\.html$/,'')
const encode=buf=>Array.from(new Uint8Array(buf)), decode=arr=>new Uint8Array(arr)
const bytes=s=>new TextEncoder().encode(s)
const random=n=>crypto.getRandomValues(new Uint8Array(n))
let salt,previous,restore=null
async function derive(password,seed){
 const k=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:seed},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function pack(items,key,seed){
 const iv=random(12)
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes(JSON.stringify(items)))
 return JSON.stringify({version:1,salt:encode(seed),iv:encode(iv),cipher:encode(cipher)})
}
function persist(value,expected){
 if(localStorage.getItem(storageKey)!==expected)throw Error('The tracker changed in another tab. Reload before editing.')
 localStorage.setItem(storageKey,value)
 previous=value
}
function openVault(){
 try{
  const current=localStorage.getItem(storageKey)
  $('unlock').hidden=!!secret;$('manage').hidden=!secret;$('restore').hidden=!!secret||!!current
  $('repeat').hidden=!!current
  $('access').textContent=current?'Unlock':'Create private tracker'
  $('guide').textContent=secret?'Changes are saved on this browser. Use an encrypted backup to move to another device.':current?'Enter your passphrase to load saved jobs and notes on this browser. Until you unlock it, all public listings remain visible, including jobs you applied to or marked NA.':'Choose at least 12 characters. The passphrase cannot be recovered. This browser starts with an empty tracker, separate from any other site.'
  $('error').textContent='';$('upload').value='';restore=null
  $('vault').showModal()
 }catch{$('message').textContent='Allow browser storage to use the private tracker.'}
}
$('lock').onclick=()=>{pending=null;openVault()}
$('upload').onchange=async()=>{
 const file=$('upload').files[0];restore=null
 if(!file)return
 try{
  if(file.size>20000000)throw Error()
  const raw=await file.text(),v=JSON.parse(raw)
  if(v.version!==1||!Array.isArray(v.cipher)||v.iv?.length!==12||v.salt?.length!==16)throw Error()
  restore=raw;$('repeat').hidden=true;$('access').textContent='Restore and unlock'
  $('guide').textContent='Enter the passphrase for this backup.';$('error').textContent=''
 }catch{$('error').textContent='Choose a valid QA tracker backup.';$('upload').value='';$('repeat').hidden=false;$('access').textContent='Create private tracker'}
}
$('unlock').onsubmit=async e=>{
 e.preventDefault()
 const btn=$('access');btn.disabled=true
 try{
  const current=localStorage.getItem(storageKey), raw=current||restore, pass=$('password').value
  if(!raw&&(pass.length<12||pass!==$('password2').value)){$('error').textContent='Use at least 12 characters and repeat the same passphrase.';return}
  const v=raw?JSON.parse(raw):null
  const seed=v?decode(v.salt):random(16),key=await derive(pass,seed)
  let data={}
  if(v){
   const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(v.iv)},key,decode(v.cipher))
   data=JSON.parse(new TextDecoder().decode(plaintext))
   if(v.version!==1||!data||typeof data!=='object'||Array.isArray(data)||Object.values(data).some(r=>!Number.isInteger(r.s)||r.s<0||r.s>6||typeof r.n!=='string'||!Array.isArray(r.log)))throw Error()
  }
  if(!$('vault').open)return
  if(!current)persist(raw||await pack(data,key,seed),null)
  else previous=current
  records=data;secret=key;salt=seed
  $('vault').close();render()
  if(typeof pending==='string'){view=pending;reset()}else if(pending)openEditor(pending)
  pending=null
 }catch{$('error').textContent='Unlock failed. Check the passphrase, file and browser storage.'}
 finally{btn.disabled=false}
}
$('vault').onclose=()=>{$('unlock').reset();restore=null;$('upload').value=''}
$('backup').onclick=()=>{
 const a=el('a'),u=URL.createObjectURL(new Blob([previous],{type:'application/json'}))
 a.href=u;a.download='qa-'+new Date().toISOString().slice(0,10)+'.backup.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(u),30000)
}
function lock(){
 secret=null;records={};previous=null;pending=null;editing=null;salt=null
 $('vault').close();$('editor').close();view='active';render()
}
$('lockNow').onclick=lock
window.addEventListener('storage',e=>{if(secret&&(!e.key||e.key===storageKey)){lock();$('message').textContent='Tracker changed in another tab. Unlock again to see it.'}})
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
for(const [i,s] of statuses.entries())$('status').add(new Option(s,i))
function openEditor(j){
 if(!secret){pending=j;return openVault()}
 editing=j
 const r=record(j)
 $('job').textContent=j.company+' · '+j.title
 $('status').value=r.s;$('note').value=r.n;$('saveError').textContent=''
 $('history').textContent=r.log.map(([i,t])=>statuses[i]+' · '+when(t,true)).join('  /  ')
 $('editor').showModal()
}
$('editor').onclose=()=>{$('note').value='';$('history').textContent='';$('job').textContent=''}
$('track').onsubmit=async e=>{
 e.preventDefault();$('save').disabled=true
 try{
  const key=secret,expected=previous,j=editing,r=record(j),s=Number($('status').value)
  const log=s===r.s?r.log:[...r.log,[s,new Date().toISOString()]]
  const next={...records,[j.id]:{s,n:$('note').value,log}}
  const value=await pack(next,key,salt)
  if(secret!==key||!$('editor').open)return
  persist(value,expected);records=next;$('editor').close();render()
  if(inView(j,'applied',s)&&!inView(j,'applied',r.s)){
   const notice=el('span','Moved to Applied.')
   $('message').replaceChildren(notice)
   setTimeout(()=>notice.remove(),4000)
  }
 }catch{$('saveError').textContent='Could not save. Check browser storage or reload if another tab made changes.'}
 finally{$('save').disabled=false}
}
refresh()
