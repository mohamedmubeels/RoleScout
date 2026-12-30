import fs from 'node:fs';
import path from 'node:path';
import {randomBytes, createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const scope='https://www.googleapis.com/auth/gmail.readonly';
const api='https://gmail.googleapis.com/gmail/v1/users/me/messages';
const callbackPath='/oauth/gmail/callback';
const query='newer_than:45d -in:sent -in:drafts -category:promotions {subject:interview subject:assessment subject:internship subject:application subject:shortlisted subject:recruitment subject:offer subject:hackathon subject:NQT subject:AgniVeer subject:placement subject:"coding challenge" subject:"hiring test" subject:"admit card" subject:"Indian Army" subject:"campus drive"}';
const random=()=>randomBytes(32).toString('base64url');
const decode=data=>Buffer.from(data||'','base64url').toString('utf8');
const clean=s=>String(s||'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();

function date(y,m,d,h,min,zone){
 const day=[y,m,d].map(x=>String(x).padStart(2,'0')).join('-');
 const t=new Date(day+'T00:00:00Z');
 if(!Number.isFinite(+t)||t.toISOString().slice(0,10)!==day)return '';
 if(h==null)return day;
 if(!zone||h>23||min>59)return '';
 const stamp=day+'T'+String(h).padStart(2,'0')+':'+String(min).padStart(2,'0')+':00'+zone;
 return Number.isFinite(Date.parse(stamp))?stamp:'';
}

// Only explicit, unambiguous years and zones. Never infer dates from weekday names.
function textDate(s){
 const month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.toLowerCase().split(' ');
 const days=[...s.matchAll(/\b(?:(20\d\d)-(\d\d)-(\d\d)|(\d{1,2})(?:st|nd|rd|th)?[ -]+([a-z]{3,9})[ ,\-]+(20\d\d)|([a-z]{3,9})[ -]+(\d{1,2})(?:st|nd|rd|th)?[ ,\-]+(20\d\d))\b/ig)]
 .filter(m=>m[1]||month.includes((m[5]||m[7]).slice(0,3).toLowerCase()));
 if(days.length!==1)return '';
 const [,y,m,d,dd,mon,yr,mon2,dd2,yr2]=days[0];
 const args=y?[y,m,d]:[yr||yr2,month.indexOf((mon||mon2).slice(0,3).toLowerCase())+1,dd||dd2];
 const clocks=[...s.matchAll(/\b(\d{1,2})(?::(\d\d))?\s*(am|pm)?\s*(IST|India Standard Time|UTC|GMT|Asia\/Kolkata|[+-]\d\d:?\d\d)\b/ig)].filter(t=>t[2]||t[3]);
 if(!clocks.length)return /\b\d{1,2}(?::\d\d|\s*(?:am|pm))\b/i.test(s)?'':date(...args);
 if(clocks.length!==1||/(?:GMT|UTC)\s*[+-]|\b(?:choose|pick|book|select) (?:a |your )?(?:time|slot)|\bor\s+\d|\d\s*(?:am|pm)?\s*(?:-|–|to)\s*\d/i.test(s.replace(days[0][0],'')))return '';
 let [,h,min='00',ampm,z]=clocks[0];
 if(ampm&&(+h<1||+h>12))return '';
 if(ampm)h=+h%12+(/pm/i.test(ampm)?12:0);
 return date(...args,h,min,/^(IST|India Standard Time|Asia\/Kolkata)$/i.test(z)?'+05:30':/^(UTC|GMT)$/i.test(z)?'Z':z.replace(/^([+-]\d\d)(\d\d)$/,'$1:$2'));
}

function calendarDate(ics){
 const matches=[...ics.matchAll(/^DTSTART([^:\r\n]*):(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?\r?$/gim)];
 if(matches.length!==1||/^RRULE:/im.test(ics))return '';
 const [,params,y,m,d,h,min,utc]=matches[0];
 const tz=/TZID="?([^";\r\n]+)"?/i.exec(params)?.[1];
 return date(y,m,d,h,min,utc?'Z':/^(Asia\/Kolkata|Asia\/Calcutta|India Standard Time)$/i.test(tz)?'+05:30':tz==='UTC'?'Z':'');
}

export function parseMessage(msg){
 if(!/^[a-f0-9]{1,40}$/i.test(msg.id)||!/^[a-f0-9]{1,40}$/i.test(msg.threadId))return null;
 const header=n=>msg.payload?.headers?.find(h=>h.name?.toLowerCase()===n)?.value;
 const title=clean(header('subject')).slice(0,200);
 const source=clean(header('from')).slice(0,150)||'Gmail';
 const parts=[];
 function walk(part){if(!part)return;parts.push(part);for(const item of part.parts||[])walk(item)}
 walk(msg.payload);
 const cal=parts.find(p=>p.mimeType==='text/calendar'||/\.ics$/i.test(p.filename||''));
 const ics=decode(cal?.body?.data).replace(/\r?\n[ \t]/g,'');
 const plain=parts.find(p=>p.mimeType==='text/plain'&&!p.filename);
 const text=clean(decode(plain?.body?.data).split(/\r?\n(?:On .+ wrote:|From: |>|--+\s*Original Message)/i)[0]||msg.snippet).slice(0,2400);
 const context=title+' '+text;
 const category=/\binterview\b/i.test(title)?'Interview':/hackathon|coding challenge/i.test(title)?'Hackathon':/indian (?:army|navy|air force)|agniveer/i.test(title)?'Defence':/assessment|\b(?:NQT|exam|test|admit card)\b/i.test(title)?'Exam':/interview (?:invitation|scheduled|with|on)|invite you (?:for|to) an interview/i.test(text)?'Interview':'Reply';
 const rejected=/not (?:selected|shortlisted|moving forward|progressing)|will not (?:be )?(?:mov|proceed)|regret to inform|unsuccessful|rejection/i.test(context);
 const cancelled=/^(?:METHOD:CANCEL|STATUS:CANCELLED)\b/im.test(ics)||/\bcancel(?:led|ed|lation)\b/i.test(title)||/\b(?:has been|is) cancel(?:led|ed)\b/i.test(text);
 const moved=/reschedul|postpon/i.test(context);
 const when=cancelled||rejected||category==='Reply'?'':cal?calendarDate(ics):moved?'':textDate(text||title);
 const status=cancelled?'Cancelled':rejected?'Rejected':/offer letter|job offer|internship offer/i.test(title)?'Offer':when.includes('T')?'Scheduled':category==='Reply'?'Received':'Review';
 const note=cancelled?'Cancellation detected. Check the original message.':rejected?'Possible rejection. Check Gmail.':status==='Offer'?'Possible offer. Verify the sender.':when.includes('T')?(cal?'Calendar invitation':'Time extracted from email')+' · Verify in Gmail.':moved?'Schedule change. Confirm the new time in Gmail.':status==='Review'?'Confirm date, time and time zone in Gmail.':'Read the original message in Gmail.';
 return {id:'gmail-'+msg.id,threadId:msg.threadId,title:title||'Recruitment update',category,when,note,source,status,url:'https://mail.google.com/mail/u/0/#all/'+msg.threadId};
}

// Protect the refresh token with CurrentUser DPAPI on Windows. No secrets in process arguments.
function protect(value,opening){
 if(process.platform!=='win32')return value;
 const command="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $v=[Console]::In.ReadToEnd(); "+
 (opening?"[Console]::Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($v),$null,'CurrentUser')))":"[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($v),$null,'CurrentUser')))");
 try{return execFileSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',command],{input:value,encoding:'utf8',windowsHide:true,stdio:['pipe','pipe','ignore'],timeout:12000})}
 catch{throw Error('Windows could not access private Gmail storage.')}
}

export function createMail(dir,origin,fetcher=fetch,vault=protect){
 const credentials=path.join(dir,'gmail-client.json'),token=path.join(dir,'gmail-token.json');
 const redirect_uri=new URL(callbackPath,origin).href;
 if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))throw Error('Local Gmail callback required.');
 let pending,epoch=0,access,expiry=0;
 function configure(jsonObject){
  if(fs.existsSync(token))throw Error('Disconnect Gmail before replacing your credentials.');
  const {client_id,client_secret}=jsonObject?.installed||{};
  if(typeof client_id!=='string'||!/^[a-z0-9._-]{1,255}\.apps\.googleusercontent\.com$/i.test(client_id)||typeof client_secret!=='string'||!client_secret.trim()||client_secret.length>512)throw Error('Choose the Google OAuth Desktop app JSON file.');
  const tmp=credentials+'.'+random();
  try{
   fs.mkdirSync(dir,{recursive:true,mode:0o700});
   fs.writeFileSync(tmp,JSON.stringify({installed:{client_id,client_secret}}),{mode:0o600,flag:'wx'});
   fs.renameSync(tmp,credentials);
  }catch{throw Error('Could not save Gmail configuration.')}
  pending=access=null;expiry=0;epoch++;
  return status();
 }
 function client(){
  try{const {client_id,client_secret}=JSON.parse(fs.readFileSync(credentials,'utf8')).installed;
   if(client_id?.endsWith('.apps.googleusercontent.com')&&client_secret)return {client_id,client_secret}
  }catch{}
  throw Error('Place your Google Desktop OAuth file gmail-client.json in the RoleScout data folder.');
 }
 function status(){
  let configured=false;
  try{client();configured=true}catch{}
  return {configured,connected:configured&&fs.existsSync(token)};
 }
 async function call(url,options){
  try{
   const r=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});
   if(r.ok)return await r.json();
   if(r.status===401||r.status===400)access=null;
   throw Error('HTTP '+r.status);
  }catch(e){throw Error('Gmail request failed. '+(/^HTTP \d{3}$/.test(e.message)?e.message+'. ':'')+'Check your network and Gmail authorization.')}
 }
 const exchange=body=>call('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({...client(),...body})});
 function refreshToken(){try{return vault(JSON.parse(fs.readFileSync(token,'utf8')).refresh,true)}catch{throw Error('Reconnect Gmail to continue.')}} 
 async function connect(){
  if(status().connected)throw Error("Disconnect before switching accounts.");
  const verifier=random(),state=random();
  pending={state,verifier,until:Date.now()+600000};
  return 'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:client().client_id,redirect_uri,response_type:'code',scope,state,access_type:'offline',prompt:'consent',code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')});
 }
 async function callback(url){
  if(!pending||url.origin!==origin||url.pathname!==callbackPath||Date.now()>pending.until||url.searchParams.get('state')!==pending.state)throw Error('Gmail sign-in expired or invalid. Try connecting again.');
  const code_verifier=pending.verifier,code=url.searchParams.get('code'),session=++epoch;pending=null;
  if(!code)throw Error('Gmail permission was not granted.');
  const data=await exchange({code,redirect_uri,code_verifier,grant_type:'authorization_code'});
  if(session!==epoch||!data.refresh_token||!data.access_token||!data.scope?.split(' ').includes(scope))throw Error('Gmail read-only access was not granted.');
  try{
   const tmp=token+'.'+random();
   fs.writeFileSync(tmp,JSON.stringify({refresh:vault(data.refresh_token,false)}),{mode:0o600,flag:'wx'});fs.renameSync(tmp,token);
  }catch{throw Error('Failed to save Gmail authorization securely.')}
  access=data.access_token;expiry=Date.now()+1000*(data.expires_in-90);
 }
 async function disconnect(){
  epoch++;pending=access=null;expiry=0;
  if(!fs.existsSync(token))return;
  let refresh;
  try{refresh=refreshToken()}catch{}
  fs.unlinkSync(token);
  try{
   if(refresh&&(await fetcher('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token:refresh}),redirect:'error',signal:AbortSignal.timeout(10000)})).ok)return;
  }catch{}
  throw Error('Local access removed. Revoke the app in Google Account connections as well.');
 }
 async function sync(){
  const session=epoch;
  if(!status().connected)throw Error('Connect Gmail first.');
  if(!access||!(expiry>Date.now())){
   const data=await exchange({refresh_token:refreshToken(),grant_type:'refresh_token'});
   if(session!==epoch||!data.access_token)throw Error('Reconnect Gmail.');
   access=data.access_token;expiry=Date.now()+1000*(data.expires_in-90);
  }
  const headers={Authorization:'Bearer '+access};
  const get=url=>{if(session!==epoch)throw Error('Gmail disconnected.');return call(url,{headers})};
  const list=await get(api+'?'+new URLSearchParams({q:query,maxResults:'50'}));
  const rows=[];
  for(let i=0;i<(list.messages||[]).length;i+=4){
   const items=await Promise.all(list.messages.slice(i,i+4).map(async({id})=>{
    if(!/^[a-f0-9]{1,40}$/i.test(id))return null;
    const msg=await get(api+'/'+id+'?format=full');
    const find=p=>p?.mimeType==='text/calendar'||/\.ics$/i.test(p?.filename||'')?p:p?.parts?.map(find).find(Boolean);
    const cal=find(msg.payload);
    if(cal?.body?.attachmentId&&cal.body.size<200000){
     const file=await get(api+'/'+id+'/attachments/'+encodeURIComponent(cal.body.attachmentId));
     cal.body.data=file.data;
    }
    return {row:parseMessage(msg),at:Number(msg.internalDate)};
   }));
   rows.push(...items.filter(x=>x?.row));
  }
  if(session!==epoch)throw Error('Gmail disconnected.');
  return rows.sort((a,b)=>a.at-b.at).map(x=>({...x.row,receivedAt:x.at}));
 }
 return {status,configure,connect,callback,disconnect,sync};
}
