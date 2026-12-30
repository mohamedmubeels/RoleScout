import {createAgenda} from './agenda.mjs';
import {listingKey,trackerCSV} from './tracker.mjs';
import {classify,defaults,cleanFilters,fits} from './filters.mjs';import {parseResume} from './resume-import.mjs';
import {progress,record} from './daily.mjs';import {canonicalKey} from './agents.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {feeds,assisted} from './source-registry.mjs';
import {resumePdf} from './resume-pdf.mjs';
import {localModelReview} from './local-ai.mjs';
import {buildIndex,ingest,concurrent,evidencePoints,agentNames} from './agents.mjs';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
const PORT=Number(process.env.PORT||8790), ORIGIN='http://127.0.0.1:'+PORT;
const STORE=process.env.ROLESCOUT_STORE||path.join(ROOT,'data.json');
const agenda=createAgenda(path.dirname(STORE),ORIGIN);
const initial={enabled:false,lastRun:null,lastAutoDate:null,filters:defaults,profile:safeProfile({}),sources:feeds.map(([company,type,slug])=>({id:randomUUID(),company,type,slug})),jobs:[],logs:[]};
let state;try{state=JSON.parse(fs.readFileSync(STORE,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e;state=initial}
state.filters ||= defaults;state.sourceHealth ||= {}; state.agentStats ||= {}; if(state.registryVersion!==4){for(const [company,type,slug] of feeds)if(!state.sources.some(x=>x.type===type&&x.slug.toLowerCase()===slug.toLowerCase()))state.sources.push({id:randomUUID(),company,type,slug});state.registryVersion=4}
let running=false, stop=false; const controllers=new Set();
function persist(){fs.writeFileSync(STORE+'.tmp',JSON.stringify(state,null,2));fs.renameSync(STORE+'.tmp',STORE)}
let dirty=0;
function checkpoint(){if(++dirty>=12){persist();dirty=0}}
function log(message){state.logs.unshift({at:new Date().toISOString(),message});state.logs=state.logs.slice(0,100);if(running)checkpoint();else persist()}
function clean(s){return String(s??'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&amp;|&#39;|&quot;/g,' ').replace(/\s+/g,' ').trim()}
function urlSafe(s){const u=new URL(s);if(u.protocol!=='https:')throw Error('Only HTTPS listing links are accepted.');u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^source$|^lever-origin$/i.test(k))u.searchParams.delete(k);return u.href}
function screen(j,profile=state.profile){
 const body=(j.description||'')+' '+(j.location||''),t=j.title||'', all=t+' '+body;
 const fee=/\b(?:application|registration|processing|training|security deposit)\s+(?:fee|charge|deposit)\b|\bpay\s+(?:a|the)\s+(?:fee|deposit)\b/i.test(body.replace(/(?:no|zero|without|never charge an?)\s+(?:application|registration|processing|training)\s+(?:fee|charge)/gi,''));
 const {kind,compensation}=classify(j),unpaid=compensation==='Unpaid',paid=compensation==='Paid';
 const conflict=!!profile.graduation&&/graduat(?:ing|ion) (?:in )?20\d\d only/i.test(body)&&!body.includes(profile.graduation);
 const student=/\b(?:currently pursuing|currently enrolled|undergraduate|college students|bachelor.s degree|b\.tech)\b/i.test(body);
 const india=/\b(?:india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|noida|chennai|kerala|kochi|gurugram|gurgaon)\b/i.test(j.location||'');
 const remote=/\bremote\b/i.test(j.location||'')||j.remote===true;
 const expired=!!j.deadline&&j.deadline<dateIST();const relevant=/\b(?:software|developer|engineering|engineer|data science|data engineer|machine learning|artificial intelligence|AI|ML|research|backend|frontend|full stack|full-stack|computer vision|NLP|LLM|programming)\b/i.test(t);
 const internship=/\b(?:intern(?:ship|s)?|trainee|research assistant|student researcher|co-op)\b/i.test(t+' '+(j.employment||''));
 const skills=String(profile.skills||'').split(',').map(s=>s.trim()).filter(Boolean);
 const matches=skills.filter(s=>all.toLowerCase().includes(s.toLowerCase()));
 const mentorship=/\b(?:mentor|mentorship|senior engineers|research team|code reviews|supervisor)\b/i.test(body);
 const pay=fee?'Fee signal':unpaid?'Unpaid':paid?'Pay mentioned — verify':'Unknown';
 const elig=conflict?'Year conflict signal':student?'Student eligible — verify year':'Unknown';
 const reasons=[expired?'Deadline passed':null,fee?'Fee-related language detected':null,unpaid?'Unpaid language detected':null,conflict?'Graduation/year restriction detected':null,paid?'Compensation language found; confirm exact stipend':null,remote&&!india?'Remote location eligibility not established':null,!india&&!remote?'India eligibility/location unknown':null].filter(Boolean);
 let score=(conflict?0:j.verified?35:student?20:8)+Math.min(25,matches.length*5)+(mentorship?20:5)+(j.verified?15:j.sourceType==='manual'?3:10)+(j.verified?5:0);
 return {kind,compensation,internship,relevant,score,fee,unpaid,conflict,pay,elig,locationFit:india?'India':remote?'Remote — verify India eligibility':'Location review',reasons,matches,gate:expired||fee||conflict?'Screen out':'Needs review'};
}
function endpoint(s){const slug=encodeURIComponent(s.slug);if(s.type==='lever')return 'https://api.lever.co/v0/postings/'+slug+'?mode=json';if(s.type==='ashby')return 'https://api.ashbyhq.com/posting-api/job-board/'+slug+'?includeCompensation=true';if(s.type==='greenhouse')return 'https://boards-api.greenhouse.io/v1/boards/'+slug+'/jobs?content=true';throw Error('Unsupported source')}
function normalize(s,raw){let data=s.type==='lever'?raw:raw.jobs;if(!Array.isArray(data))throw Error('Unexpected source response');return data.filter(x=>x.isListed!==false).flatMap(x=>{try{
 let title=x.text||x.title, url=urlSafe(x.applyUrl||x.absolute_url||x.hostedUrl||x.jobUrl),description=clean(x.descriptionPlain||x.description||x.descriptionHtml||x.content)+' '+clean(x.compensation?.scrapeableCompensationSalarySummary||x.compensation?.compensationTierSummary||x.salaryRange?.currency||'');
 if(s.type==='lever')description+=' '+(x.lists||[]).map(z=>clean(z.text+' '+z.content)).join(' ')+' '+clean(x.additionalPlain);
 return [{key:s.type+':'+s.slug+':'+(x.id||url),company:s.company,title,url,description:description.slice(0,18000),location:clean(x.location?.name||x.location||x.categories?.location||''),employment:clean(x.employmentType||x.categories?.commitment||''),remote:x.isRemote===true,deadline:String(x.validThrough||x.deadline||'').match(/^\d{4}-\d{2}-\d{2}/)?.[0]||'',sourceType:s.type,sourceId:s.id,checked:new Date().toISOString()}]
 }catch{return []}})}
async function scan(){if(running)return;if(process.env.ROLESCOUT_TEST!=='1')void agenda.check().catch(()=>{});running=true;stop=false;let added=0,success=0,failed=0;const index=buildIndex(state.jobs);const totals={seen:0,added:0,updated:0,duplicates:0,irrelevant:0,blocked:0,review:0};log('Discovery agent: scan started (max 3 parallel feeds)');try{
await concurrent([...state.sources],3,async s=>{await new Promise(resolve=>setTimeout(resolve,850));if(stop)return;const controller=new AbortController();controllers.add(controller);const timeout=setTimeout(()=>controller.abort(),s.type==='lever'?65000:18000);try{
let raw,complete=true; if(s.type==='lever'){raw=[];const limit=100;for(let page=0;page<20;page++){let response;try{response=await fetch(endpoint(s)+'&skip='+page*limit+'&limit='+limit,{signal:controller.signal,headers:{Accept:'application/json'},redirect:'error'});if(!response.ok)throw Error('HTTP '+response.status);const batch=await response.json();if(!Array.isArray(batch))throw Error('Invalid feed payload');raw.push(...batch);if(batch.length<limit)break;if(page===19)complete=false}catch(error){if(!raw.length)throw error;complete=false;break}}}else{const response=await fetch(endpoint(s),{signal:controller.signal,headers:{Accept:'application/json'},redirect:'error'});if(!response.ok)throw Error('HTTP '+response.status);raw=await response.json()}
const rows=normalize(s,raw);if(stop)return;const listed=(s.type==='lever'?raw:raw.jobs).filter(x=>x?.isListed!==false).length;if(rows.length!==listed)complete=false;const stats=ingest(state.jobs,index,rows,screen);for(const k of Object.keys(totals))totals[k]+=stats[k];added+=stats.added;success++;const keys=new Set(rows.map(x=>x.key));if(complete){for(const j of state.jobs)if(j.sourceId===s.id&&!keys.has(j.key)){j.closed=true;j.verified=false}}state.sourceHealth[s.id]={status:complete?'Reachable':'Partial',at:new Date().toISOString(),postings:rows.length,added:stats.added};log(s.company+': '+rows.length+' public postings / '+stats.added+' new listing(s)'+(complete?'':' (partial scan)'))
}catch(e){if(!stop){failed++;state.sourceHealth[s.id]={status:'Failed',at:new Date().toISOString(),error:e.message};log(s.company+': '+e.message)}}finally{clearTimeout(timeout);controllers.delete(controller)}},()=>stop)
}finally{running=false;state.agentStats=totals;state.lastRun={at:new Date().toISOString(),added,success,failed,stopped:stop,totals};log('Pipeline '+(stop?'stopped':'finished')+': '+totals.seen+' normalized, '+added+' new, '+success+' feeds reachable, '+failed+' failed');}}
function dateIST(){return new Date(Date.now()+19800000).toISOString().slice(0,10)}
function timeIST(){return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())}
function tick(){agenda.tick();if(state.enabled&&!running&&timeIST()>='08:00'&&state.lastAutoDate!==dateIST()){state.lastAutoDate=dateIST();persist();void scan()}}
// Cache only derived fields. Profile edits, a new IST day or changed inputs invalidate them.
const views=new WeakMap();
function view(j,today){
 const old=views.get(j);
 if(old&&old.day===today&&old.profile===state.profile&&old.filters===state.filters&&
    old.description===j.description&&old.title===j.title&&old.location===j.location&&
    old.verified===j.verified&&old.deadline===j.deadline&&old.employment===j.employment&&
    old.remote===j.remote&&old.company===j.company&&old.sourceType===j.sourceType)return old.result;
 const result=fits(j,state.filters)?{j,screen:screen(j)}:null;
 views.set(j,{day:today,profile:state.profile,filters:state.filters,description:j.description,
   title:j.title,location:j.location,verified:j.verified,deadline:j.deadline,employment:j.employment,
   remote:j.remote,company:j.company,sourceType:j.sourceType,result});
 return result;
}
function publicState(params=new URLSearchParams()){const query=String(params.get('q')||'').toLowerCase(),stage=params.get('stage')||'',page=Math.max(1,Number(params.get('page'))||1);const today=dateIST(),scored=state.jobs.map(j=>view(j,today)).filter(Boolean);const metrics={total:scored.length,verified:scored.filter(({j})=>j.verified&&!j.closed).length,review:scored.filter(({j,screen})=>j.status==='Review'&&!j.closed&&screen.gate!=='Screen out').length,applied:scored.filter(({j})=>['Applied','Interview','Offer'].includes(j.status)).length};const filtered=scored.filter(({j,screen})=>[j.company,j.title,j.location].join(' ').toLowerCase().includes(query)&&(!stage||(stage==='Ready'?j.status==='Approved'&&j.verified&&!j.closed&&!j.receipt&&screen.gate!=='Screen out':stage==='screenout'?j.closed||screen.gate==='Screen out':j.status===stage))).sort((a,b)=>Number(b.j.verified)-Number(a.j.verified)||b.screen.score-a.screen.score);return {...state,daily:progress(state.jobs),running,origin:ORIGIN,extensionDirectory:path.join(ROOT,'chrome-extension'),assisted,agentNames,metrics,page,totalPages:Math.max(1,Math.ceil(filtered.length/100)),filteredCount:filtered.length,jobs:filtered.slice((page-1)*100,page*100).map(({j,screen})=>({...j,description:undefined,screen}))}}
function jobBy(id){const j=state.jobs.find(x=>x.id===id);if(!j)throw Error('Job not found');return j}
function safeProfile(p){let out={};for(const k of ['name','email','phone','location','degree','college','graduation','github','linkedin','skills','projects'])out[k]=String(p[k]||'').trim().slice(0,k==='projects'?12000:2000);out.verified=p.verified===true;return out}
function packet(j){if(!state.profile.verified)throw Error('Review and confirm your master profile first.');const p=state.profile,r=screen(j),projects=p.projects.split('\n').filter(Boolean).map((text,i)=>({text,i,score:r.matches.filter(k=>text.toLowerCase().includes(k.toLowerCase())).length})).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.text);return {name:p.name,email:p.email,phone:p.phone,location:p.location,github:p.github,linkedin:p.linkedin,degree:p.degree,college:p.college,graduation:p.graduation,skills:p.skills,projects,summary:'Interested in '+j.title+'.',subject:'Application for '+j.title,body:'Hello '+j.company+' hiring team,\n\nI am '+p.name+'. I am interested in your '+j.title+' opportunity. '+(r.matches.length?'My profile includes '+r.matches.join(', ')+'. ':'')+'My projects include '+(projects[0]||'work documented in my resume')+'.\n\nI would welcome the opportunity to discuss my fit. Thank you for your consideration.\n\nRegards,\n'+p.name,url:j.url,recipient:j.recipient||'',approved:j.status==='Approved'&&j.verified&&!j.closed&&!j.receipt&&fits(j,state.filters)&&r.gate!=='Screen out'};}
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
async function body(req){let str='';for await(const chunk of req){str+=chunk;if(str.length>1000000)throw Error('Request too large')}return JSON.parse(str||'{}')}
const files={'/agenda-ui.js':'agenda-ui.js','/agenda.css':'agenda.css','/glass.css':'glass.css','/':'index.html','/app.js':'app.js','/style.css':'style.css'};
const server=http.createServer(async(req,res)=>{try{
 if(req.headers.host!=='127.0.0.1:'+PORT&&req.headers.host!=='localhost:'+PORT){return send(res,403,{error:'Local access only'})}
 const u=new URL(req.url,ORIGIN);if(req.method==='GET'&&u.pathname==='/api/health'){
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end(process.env.ROLESCOUT_DESKTOP||'RoleScout')
 }

 if(req.method==='GET'&&u.pathname==='/oauth/gmail/callback'){
  let message='Gmail connected. Return to RoleScout and open Inbox & schedule.';
  try{await agenda.callback(u)}catch{message='Gmail connection failed. Return to RoleScout and start a new connection.'}
  res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});return res.end(message)
 }
 if(req.method==='GET'&&u.pathname==='/api/agenda')return send(res,200,await agenda.handle('state'));
 if(req.method==='GET'&&u.pathname==='/api/reminder'&&process.env.ROLESCOUT_DESKTOP&&!req.headers.origin&&!req.headers['sec-fetch-site']){
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end(agenda.reminder())
 }
 if(req.method==='GET'&&u.pathname==='/api/jobs.csv'){
  res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename=RoleScout-jobs.csv','Cache-Control':'no-store'});
  return res.end(trackerCSV(state.jobs,screen))
 }
 if(req.method==='GET'&&u.pathname==='/desktop.js'){
  res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync(path.join(ROOT,'desktop.js')))
 }
 if(req.method==='GET'&&Object.hasOwn(files,u.pathname)){const f=files[u.pathname];res.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'Cache-Control':'no-store'});let content=fs.readFileSync(path.join(ROOT,['agenda-ui.js','agenda.css','glass.css'].includes(f)?'':'public',f),'utf8');
 if(f==='index.html')content=content.replace('</head>','<link rel="stylesheet" href="/glass.css"><script defer src="/desktop.js"></script><link rel="stylesheet" href="/agenda.css"><script defer src="/agenda-ui.js"></script></head>');
 return res.end(content)}
 if(req.method==='GET'&&u.pathname==='/api/export'){res.writeHead(200,{'Content-Type':'application/json','Content-Disposition':'attachment; filename=rolescout-backup.json','Cache-Control':'no-store'});return res.end(JSON.stringify(state,null,2))}
 if(req.method==='GET'&&u.pathname==='/api/state')return send(res,200,publicState(u.searchParams));
 if(req.method==='GET'&&u.pathname==='/api/job'){const j=jobBy(u.searchParams.get('id'));return send(res,200,{...j,screen:screen(j),points:evidencePoints(j)})}
 if(req.method==='GET'&&u.pathname==='/api/resume'){const j=jobBy(u.searchParams.get('id'));const pdf=resumePdf(packet(j));res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename=rolescout-resume.pdf','Cache-Control':'no-store'});return res.end(pdf)}
 if(req.method==='GET'&&u.pathname==='/api/packet'){const p=packet(jobBy(u.searchParams.get('id')));return send(res,200,{...p,resumeBase64:p.approved?resumePdf(p).toString('base64'):''})}
 if(req.method!=='POST'||!u.pathname.startsWith('/api/'))return send(res,404,{error:'Not found'});
 if(req.headers.origin!==ORIGIN&&req.headers.origin!=='http://localhost:'+PORT)return send(res,403,{error:'Origin rejected'});
 if(u.pathname!=='/api/resume-import'&&!String(req.headers['content-type']).startsWith('application/json'))return send(res,415,{error:'JSON required'});
 if(u.pathname==='/api/resume-import'){const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>4194304)throw Error('Maximum 4 MB');chunks.push(c)}return send(res,200,parseResume(u.searchParams.get('name')||'',Buffer.concat(chunks)))}const b=await body(req);
 if(u.pathname.startsWith('/api/agenda/'))return send(res,200,await agenda.handle(u.pathname.slice(12),b));
 switch(u.pathname){
 case '/api/toggle':state.enabled=Boolean(b.enabled);persist();if(state.enabled&&!running){state.lastAutoDate=dateIST();persist();void scan()}else if(!state.enabled&&running){stop=true;for(const c of controllers)c.abort()}break;
 case '/api/filters':state.filters=cleanFilters(b);persist();if(b.run&&!running)void scan();break;
 case '/api/scan':if(!running)void scan();break;
 case '/api/stop':stop=true;for(const c of controllers)c.abort();break;
 case '/api/ai-review':{const j=jobBy(b.id);try{j.aiReview=await localModelReview(j,state.profile.skills,String(b.model||''));persist();log('Local model advisory review completed for '+j.company)}catch(e){throw Error('Local AI review unavailable: '+e.message+'. Run Ollama with an installed model first; the rules-based screening still works.')}break}
 case '/api/profile':if(b.verified&&!String(b.name||'').trim())throw Error('Name required');state.profile=safeProfile(b);for(const j of state.jobs)if(j.status==='Approved')j.status='Review';persist();break;
 case '/api/source':if(!['ashby','lever','greenhouse'].includes(b.type)||!/^[a-zA-Z0-9_-]{1,80}$/.test(b.slug)||!String(b.company||'').trim())throw Error('Enter a valid employer, board type and slug.');if(state.sources.some(s=>s.type===b.type&&s.slug.toLowerCase()===b.slug.toLowerCase()))throw Error('Source already exists');state.sources.push({id:randomUUID(),company:String(b.company).slice(0,100),type:b.type,slug:b.slug});persist();break;
 case '/api/remove-source':state.sources=state.sources.filter(s=>s.id!==b.id);persist();break;
 case '/api/import':{if(!Array.isArray(b.jobs)||b.jobs.length>2000)throw Error('Import an array of up to 2,000 listings.');const index=buildIndex(state.jobs),known=new Set(state.jobs.map(listingKey));let imported=0,invalid=0;for(const x of b.jobs){try{const company=String(x.company||x.employer||'').trim().slice(0,150),title=String(x.title||x.role||'').trim().slice(0,150),url=urlSafe(x.url||x.applicationUrl),description=String(x.description||x.evidence||'').slice(0,18000);if(!company||!title)throw Error('Missing company or title');const row={key:'manual:'+url,deadline:String(x.deadline||'').match(/^\d{4}-\d{2}-\d{2}$/)?.[0]||'',company,title,url,description,location:String(x.location||'').slice(0,150),employment:String(x.employment||''),sourceType:'manual',checked:new Date().toISOString()};const identity=listingKey(row);
 if(known.has(identity))continue;
 const prior=index.byUrl.get(canonicalKey(url));
 if(prior&&prior.sourceType!=='manual')continue;
 known.add(identity);
 state.jobs.push({...row,key:'manual:'+identity,id:randomUUID(),status:'Review',verified:false,evidence:'',closed:false,recipient:''});
 imported++}catch{invalid++}}persist();log('Import agent: '+imported+' new, '+invalid+' invalid; no imported listing is pre-approved');break}
 case '/api/manual':{const j={key:'manual:'+urlSafe(b.url),company:String(b.company||'').trim(),title:String(b.title||'').trim(),url:urlSafe(b.url),location:String(b.location||''),description:String(b.description||'').slice(0,18000),employment:String(b.employment||''),sourceType:'manual',checked:new Date().toISOString()};if(!j.company||!j.title)throw Error('Employer and role required');if(state.jobs.some(x=>canonicalKey(x.url)===canonicalKey(j.url)))throw Error('Already tracked');state.jobs.push({...j,id:randomUUID(),status:'Review',verified:false,evidence:'',closed:false,recipient:''});persist();break}
 case '/api/review':{const j=jobBy(b.id);const r=screen(j);if(b.verified&&(!String(b.evidence||'').trim()||j.closed||r.gate==='Screen out'))throw Error('Cannot verify a closed or screened-out listing; record evidence and independently confirm eligibility, paid terms, no fees and official source.');j.evidence=String(b.evidence||'').slice(0,4000);j.verified=b.verified===true;j.recipient=String(b.recipient||'').trim();if(j.status==='Approved')j.status='Review';persist();break}
 case '/api/status':{const j=jobBy(b.id);if(!['Review','Approved','Applied','Interview','Offer','Rejected'].includes(b.status))throw Error('Invalid stage');if(['Approved','Applied','Interview','Offer'].includes(b.status)&&(!j.verified||!state.profile.verified||j.closed||screen(j).gate==='Screen out'))throw Error('Verify the opportunity and master profile first.');if(b.status==='Applied'&&j.status!=='Approved'&&j.status!=='Applied')throw Error('Approve first; mark applied only after your submission.');if(b.status==='Applied')record(state.jobs,j,b.ref,b.date);if(b.status==='Approved'&&!fits(j,state.filters))throw Error('Outside current search');if(b.status==='Approved'&&j.receipt)throw Error('Submission already recorded');if(['Interview','Offer'].includes(b.status)&&!j.receipt)throw Error('Record submission first');j.status=b.status;persist();break}
 default:return send(res,404,{error:'Not found'});
 }return send(res,200,publicState());
 }catch(e){send(res,400,{error:e.message})}});
if(process.env.ROLESCOUT_TEST!=='1'){
 server.listen(PORT,'127.0.0.1',()=>{
  console.log('RoleScout running at '+ORIGIN);
  const timer=setInterval(tick,60000);
  if(process.env.ROLESCOUT_DESKTOP){
   process.stdin.once('end',()=>{
    clearInterval(timer);stop=true;
    for(const c of controllers)c.abort();
    server.close();server.closeIdleConnections();
   });
   process.stdin.resume();
  }
  tick();
 });
}
export {screen,normalize,endpoint,urlSafe,packet,server,scan};



