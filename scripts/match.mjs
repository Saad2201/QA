// Pure rules. Only use location metadata for geography. Never infer eligibility from
// a company's home country, currency, an "APAC" label or an incidental mention.
export function clean(s=''){
 return String(s||'').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&amp;/gi,'&')
  .replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&(?:ndash|mdash);/gi,'-')
  .replace(/&#(?:39|x27);/gi,"'").replace(/\s+/g,' ').trim()
}
export function geo(location,workplace=''){
 const loc=clean(location), w=clean(workplace)
 const multi=loc.split(/\s*;\s*/).filter(Boolean)
 const india=/\b(india|bengaluru|bangalore|mysore|mysuru|karnataka|hubballi|hubli|dharwad|mangaluru|mangalore|udupi|belagavi|belgaum|manipal|shivamogga|tumakuru|chennai|gurugram|gurgaon|mumbai|new delhi|pune|hyderabad|noida|kochi|ahmedabad|kolkata|indore|coimbatore|jaipur|chandigarh|trivandrum)\b/i
 const local=multi.filter(v=>india.test(v))
 if(!local.length)return
 const onsite=/hybrid|on[ -]?site|in[ -]?office|office.based/i
 const remote=local.some(v=>/\bremote\b/i.test(v+' '+w)&&!onsite.test(v+' '+w)&&!/\b(non|no|not)[ -]remote\b/i.test(v))
 const where=local.join(' · '), area=/bengaluru|bangalore/i.test(where)?'B':/mysore|mysuru/i.test(where)?'M':/karnataka|hubballi|hubli|dharwad|mangaluru|mangalore|udupi|belagavi|belgaum|manipal|shivamogga|tumakuru/i.test(where)?'K':'O'
 if(remote)return {region:'R',mode:/remote/i.test(where)?where.slice(0,90):'Remote · '+where.slice(0,90),stage:'active'}
 if(area==='O' && !where.replace(/\b(india|hybrid|on[ -]?site|in|remote)\b/gi,'').match(/[a-z]/i))return
 return {region:area,mode:where.slice(0,85)+(!w||/unspecified/i.test(w)?'':' · '+w),stage:area==='O'?'move':'active'}
}
export function match(item){
 const {title,location,workplace}=item, d=clean(item.description).replace(/[–—−]/g,'-'), full=title+' '+d
 const place=geo(location,workplace)
 if(!place||d.length<100)return
 if(!/\b(qa|qe|sdet|quality assurance|quality engineer|software tester|test engineer|tester|test analyst|uat|software testing|testing engineer)\b/i.test(title))return
 if(/\b(sr|senior|lead|manager|director|principal|staff|architect|head|III|IV|mechanical|manufacturing|civil|hardware|inspector|supplier|construction|call cent(?:re|er)|BPO|food|electrical|embedded)\b/i.test(title))return
 if(/(?:call monitoring|call quality|voice process|quality of calls|unpaid|without (?:a )?stipend|pay (?:a )?(?:registration|training) fee|training fees? (?:of|required)|placement fees? (?:of|required)|no compensation|commission.only)/i.test(full))return
 if(/\b(intern(ship)?|trainee|apprentice)\b/i.test(full) && !/paid (?:intern|trainee|apprentice)|stipend.{0,25}(?:₹|INR|Rs\.?|\$|\d)|(?:₹|INR|Rs\.?|\$)\s*\d|competitive (?:salary|stipend)/i.test(full))return
 if(/(?:architect|design|build|create|own|develop|implement|maintain|lead)\w*[^.;]{0,55}(?:test|automation|playwright|selenium)\s+(?:automation\s+|test\s+)?framework|frameworks? (?:from scratch|development|ownership)|expert (?:in|with) (?:playwright|selenium)/i.test(d))return
 if(/\b(?:[1-9](?:\s*[-–]\s*\d+)?\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:professional\s+|hands[- ]on\s+|relevant\s+)?(?:experience\s+(?:in|with)\s+)?(?:qa automation|automated testing|test automation|automation testing|playwright|selenium))\b/i.test(d))return
 if(/\bSDET\b/i.test(title)&&!/\b(jr|junior|graduate|intern|trainee)\b/i.test(title))return
 const manual=/\b(manual|functional testing|regression|exploratory|acceptance testing|UAT|test cases?|smoke test|game testing)\b/i.test(d)
 const pw=/\bplaywright\b/i.test(full), api=/\b(postman|RESTful?|API testing|API tests?|swagger)\b/i.test(d)
 if(!manual&&!pw&&!api)return
 if(!/software|website|web apps?|web applications?|browser|mobile|android|ios|apis?\b|postman|jira|selenium|playwright|saas|video games?|gaming|sdlc|stlc|e-commerce|fintech|bug tracking/i.test(d))return
 if(/\b(automation|sdet|performance|security|penetration|load testing)\b/i.test(title)&&!pw&&!/\bmanual\b/i.test(title))return
 const durations=[...full.replace(/[–—−]/g,'-').matchAll(/\b(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:[-–]|\bto\b)?\s*(\d{1,2})?\s*\+?\s*(?:years?|yrs?)\b/gi)]
 const ranges=durations.filter(m=>{
   const context=full.slice(Math.max(0,m.index-60),m.index+m[0].length+70)
   return /experience|testing|software QA|automation|manual|playwright|quality assurance|defect tracking|minimum|at least|\bQA\b/i.test(context)&&!/years? (?:ago|old|in business)|founded|our history|for over \d+ years/i.test(context)
 })
 if(ranges.some(m=>Number(m[1])>=4 || (Number(m[1])>=3 && /automation|playwright|selenium|sdet/i.test(full))))return
 if(/\b(?:four|five|six|seven|eight|nine|ten)\+?\s+years? (?:of )?(?:relevant |professional |software |testing |qa )*experience/i.test(full))return
 const m=ranges.sort((a,b)=>Number(b[1])-Number(a[1]))[0]
 if(!m&&!/\b(entry.level|junior|jr|fresher|intern|trainee|associate|graduate)\b/i.test(title))return
 const exp=m?m[1]+(m[2]?'–'+m[2]:m[0].includes('+')?'+':''):'Not stated'
 const stretch=Number(m?.[1])>2||/\b(automation|sdet)\b/i.test(title)||/hands.on.{0,30}(automation|selenium|playwright)|strong.{0,30}(java|python|automation)|\b(?:k6|appium|jmeter)\b/i.test(d)
 const tags=[manual?'manual':'',api?'API':'',pw?'Playwright':'',/UAT|acceptance testing/i.test(d)?'UAT':'',/automation/i.test(d)?'automation':'',/mobile|android|ios\b/i.test(d)?'mobile':''].filter(Boolean).join(' ')
 const domain=[['Insurance',/insurance|underwriting|policyholder/i],['Web3',/web3|blockchain|crypto\b/i],['Gaming',/\bgaming|video games?|game testing/i],['Healthcare',/healthcare|clinical|medical record/i],['E-commerce',/e-?commerce|retail|shopping cart/i],['Fintech',/payment|fintech|banking|financial services/i]].find(a=>a[1].test(full))?.[0]||'Software'
 return {...place,exp,tags,domain,match:stretch?'T':manual&&m&&Number(m[1])<=2&&/manual testing|manual QA|manual software/i.test(full)?'S':'G'}
}
export function keys(j){
 const norm=v=>v.toLowerCase().replace(/[^a-z0-9]/g,'')
 const url=j.url.toLowerCase().split('#')[0].replace(/\/apply\/?$/,'').replace(/\/$/,'')
 const k=['id:'+j.id,'name:'+norm(j.company.split(' · ')[0])+'|'+norm(j.title)+'|'+j.region]
 if(!/\/(careers|hiring|jobs)$/.test(url))k.push('url:'+url)
 const req=url.match(/\/(?:jobs|postings)\/(\d{5,})\b|\/([0-9a-f]{8}-[0-9a-f-]{27,})\b/)
 if(req)k.push('req:'+norm(j.company.split(' · ')[0])+'|'+(req[1]||req[2]))
 return k
}
