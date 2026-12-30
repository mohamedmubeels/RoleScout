const $=id=>document.getElementById(id);
const origin='http://127.0.0.1:8790';
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let dashboard, stopped=false;
const key=j=>'lever:'+new URL(j.url).pathname.replace(/\/apply\/?$/,'').replace(/\/$/,'');
function eligible(j){
 return j.status==='Approved' && j.verified && !j.closed && !j.receipt &&
 j.sourceType==='lever' && j.screen?.gate!=='Screen out' &&
 /^https:\/\/jobs\.lever\.co\/[\w-]+\/[\da-f-]{36}(?:\/apply)?\/?$/i.test(j.url) &&
 Date.now()-Date.parse(j.checked)<86400000 && Date.parse(j.checked)<=Date.now();
}
async function execute(tabId,func,...args){
 const [r]=await chrome.scripting.executeScript({target:{tabId},func,args});
 if(r?.result==null)throw Error('Page unavailable or navigation in progress');
 return r.result;
}
async function api(path,body=null){
 const result=await execute(dashboard,async (path,body)=>{
  if(location.origin!=='http://127.0.0.1:8790')throw Error('Dashboard changed');
  const response=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  const data=await response.json();
  if(!response.ok)return {error:data.error||'API failed'};
  return body?{ok:true}:data;
 },path,body);
 if(result.error)throw Error(result.error);
 return result;
}
async function capacity(){
 const records=Object.entries(await chrome.storage.local.get(null)).filter(([k,v])=>k.startsWith('lever:')&&v.date===today());
 const {daily}=await api('state');
 return Math.max(0,Math.min(100-records.length,daily.remaining));
}
async function load(){
 $('jobs').replaceChildren(); $('all').checked=false; $('run').disabled=true;
 const tab=(await chrome.tabs.query({url:'http://127.0.0.1/*'})).find(t=>t.url?.startsWith(origin+'/'));
 if(!tab)throw Error('Open the local dashboard first.');
 dashboard=tab.id;
 const remaining=await capacity(), saved=await chrome.storage.local.get(null);
 const seen=new Set();let page=1;
 while(seen.size<remaining){
  const data=await api('state?stage=Ready&page='+page);
  for(const j of data.jobs){
   if(!eligible(j)||saved[key(j)]||seen.has(key(j)))continue;
   seen.add(key(j));
   const label=document.createElement('label'),box=document.createElement('input');
   box.type='checkbox';box.job=j;
   label.append(box,' '+j.company+' / '+j.title+' / '+j.location+' / '+j.url);
   $('jobs').append(label);
   if(seen.size>=remaining)break;
  }
  if(page++>=data.totalPages)break;
 }
 $('status').textContent=seen.size+' ready. '+remaining+' attempts available today. Refresh the job scan if roles are over 24 hours old.';
 $('run').disabled=!seen.size;
}
// Executed in Chrome's isolated world. Only simple, unambiguous forms qualify.
function act(url,packet,mode,preview){
 if(location.href!==url||!url.startsWith('https://jobs.lever.co/'))return 'Destination changed';
 const form=document.querySelector('form');
 if(!form||form.method!=='post'||form.action!==url||form.target&&form.target!=='_self')return 'Unexpected form destination';
 if(document.querySelector('iframe,[role=checkbox],input[type=checkbox],input[type=radio],[formaction],[formmethod],[formtarget]')||
 /captcha|agree to|consent|certify|declaration|application fee|security deposit|already applied|application submitted/i.test(document.body.innerText))return 'Needs manual review';
 const fields=[...form.elements].filter(e=>e.getClientRects().length&&!['submit','button','hidden','reset'].includes(e.type));
 const allowed={name:packet.name,email:packet.email,phone:packet.phone,'urls[GitHub]':packet.github,'urls[LinkedIn]':packet.linkedin};
 const unique=new Set();
 for(const e of fields){
  if(unique.has(e.name)||e.disabled||e.readOnly)return 'Ambiguous fields';
  unique.add(e.name);
  if(e.name==='resume'&&e.type==='file'){
   if(mode==='fill'?e.files.length!==0:e.files.length!==1||e.files[0].name!=='rolescout-resume.pdf')return 'Check attachment';
  }else if(!Object.hasOwn(allowed,e.name)||!['text','tel','email','url'].includes(e.type)||
   (mode==='fill'?!!e.value:e.value!==(allowed[e.name]||'')))return 'Unrecognized or changed fields';
 }
 if(!['name','email','resume'].every(k=>unique.has(k)))return 'Missing core fields';
 const result=globalThis.RoleScoutForm.inspect({...packet,expectedPreview:preview},mode);
 if(!result.submitReady||mode==='fill'&&!['full','email','resume PDF'].every(k=>result.filled.includes(k)))return 'Incomplete form or manual questions';
 return result;
}
async function attempt(j){
 const url='https://jobs.lever.co'+key(j).slice(6)+'/apply';
 const fresh=async()=>{
  const row=await api('job?id='+encodeURIComponent(j.id));
  if(!eligible(row)||row.url!==j.url||row.title!==j.title||row.company!==j.company)throw Error('Role changed');
  const p=await api('packet?id='+encodeURIComponent(j.id));
  if(!p.approved||p.url!==j.url||!p.resumeBase64||!p.email||!p.name)throw Error('Packet unavailable');
  return p;
 };
 const p=await fresh();
 const tab=await chrome.tabs.create({url,active:false});
 let reserved=false;
 try{
  for(let i=0;i<40;i++){
   const t=await chrome.tabs.get(tab.id);
   if(t.status==='complete'&&t.url===url)break;
   if(i===39||stopped)throw Error('Stopped, redirected or timed out');
   await wait(500);
  }
  await chrome.scripting.executeScript({target:{tabId:tab.id},files:['form-core.js']});
  const fill=await execute(tab.id,act,url,p,'fill',null);
  if(typeof fill==='string')throw Error(fill);
  await wait(2000);
  if(JSON.stringify(await fresh())!==JSON.stringify(p)||!await capacity())throw Error('Profile or quota changed');
  const k=key(j),date=today();
  if(stopped||(await chrome.storage.local.get(k))[k])throw Error('Stopped or already attempted');
  await chrome.storage.local.set({[k]:{date,status:'uncertain'}});
  reserved=true;
  if(stopped||today()!==date)throw Error('Stopped or day changed');
  const sent=await execute(tab.id,act,url,p,'submit',fill.preview);
  if(typeof sent==='string'||!sent.submissionInitiated)throw Error('Submit not confirmed');
  for(let i=0;i<30;i++){
   await wait(1000);
   const ok=await execute(tab.id,(url)=>location.href===url+'/thanks'&&!document.querySelector('form')&&
    /thank you for applying|application (?:has been )?(?:submitted|received)/i.test(document.body.innerText),url);
   if(ok){
    await api('status',{id:j.id,status:'Applied',ref:'Lever confirmation page '+url+'/thanks',date});
    await chrome.storage.local.set({[k]:{date,status:'confirmed'}});
    return 'Confirmation page recorded';
   }
  }
  throw Error('No recognized confirmation');
 }catch(e){return (reserved?'Locked, check employer before retry. ':'Skipped. ')+e.message}
 finally{await chrome.tabs.remove(tab.id).catch(()=>{})}
}
$('all').onchange=()=>{for(const box of $('jobs').querySelectorAll('input'))box.checked=$('all').checked};
$('load').onclick=()=>load().catch(e=>$('status').textContent=e.message);
$('stop').onclick=()=>{stopped=true};
$('run').onclick=async()=>{
 const jobs=[...$('jobs').querySelectorAll('input:checked')].map(b=>b.job);
 if(!jobs.length||!confirm('Send your verified application and PDF to the '+jobs.length+' selected Lever roles? This can submit real applications.'))return;
 stopped=false;$('stop').disabled=false;$('load').disabled=$('run').disabled=true;
 try{
  await navigator.locks.request('rolescout-batch',{ifAvailable:true},async lock=>{
   if(!lock)throw Error('Another batch is running.');
   for(const j of jobs){
    if(stopped||!await capacity())break;
    $('status').textContent='Processing '+j.company;
    const li=document.createElement('li');
    li.textContent=j.company+' / '+j.title+' / '+await attempt(j);
    $('log').prepend(li);
    await wait(3000);
   }
   $('status').textContent='Batch ended. Reload to refresh availability.';
  });
 }catch(e){$('status').textContent=e.message}
 finally{$('load').disabled=false;$('stop').disabled=true}
};
