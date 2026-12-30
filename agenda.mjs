import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createMail} from './mail.mjs';
import {scanNotices} from './notices.mjs';

const day=ms=>new Date(ms+19800000).toISOString().slice(0,10);
const types=['Interview','Exam','Hackathon','Defence','Reply'];
const stamp=()=>new Date().toISOString();
function cleanWhen(s){
 if(typeof s!=='string'||!s)return '';
 if(!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.test(s)||!Number.isFinite(Date.parse(s)))return '';
 if(new Date(s.slice(0,10)).toISOString().slice(0,10)!==s.slice(0,10))return '';
 return s.length===10?s:new Date(s).toISOString();
}
export function timeline(items,now=Date.now()){
 const sorted=items.map(item=>{
  const when=cleanWhen(item.when);
  const timed=when.length>10;
  const past=when&&(timed?Date.parse(when)<now:when<day(now));
  const inactive=['Cancelled','Rejected','Superseded','Done'].includes(item.status);
  const group=inactive?'Archive':past?'Past':!when||item.status==='Review'?'Review':'Upcoming';
  return {...item,when,group,timed,conflict:false};
 }).sort((a,b)=>(a.when||'z').localeCompare(b.when||'z'));
 let prev;
 for(const item of sorted){
  if(item.group!=='Upcoming'||!item.timed)continue;
  if(prev&&Date.parse(item.when)-Date.parse(prev.when)<3600000)item.conflict=prev.conflict=true;
  prev=item;
 }
 return sorted;
}
export function mergeMail(previous,updates){
 // Keep history, but show only the latest interview change in a conversation.
 const rows=new Map(previous.map(x=>[x.id,{...x}]));
 const fresh=updates.filter(x=>x.id&&!rows.has(x.id));
 for(const item of fresh){
  const row={...item,id:item.id,kind:'mail'};
  rows.set(row.id,row);
 }
 const byThread=new Map();
 for(const row of rows.values()){
  if(row.threadId&&row.status!=='Superseded'&&(row.category==='Interview'||['Cancelled','Rejected'].includes(row.status))){
   const prev=byThread.get(row.threadId);
   if(prev){
    const earlier=Number(row.receivedAt||0)<Number(prev.receivedAt||0)?row:prev;
    earlier.status='Superseded';
    if(earlier===row)continue;
   }
   byThread.set(row.threadId,row);
  }
 }
 return [...rows.values()].slice(-600);
}
export function createAgenda(dir,origin,mail=createMail(dir,origin),scan=scanNotices){
 const file=path.join(dir,'agenda.local.json');
 const db=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{manual:[],mail:[],notices:[]};
 const save=()=>{fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(db),{mode:0o600});fs.renameSync(file+'.tmp',file)};
 const items=()=>timeline([...db.manual,...db.mail,...db.notices]);
 let syncing=false,checking=false,epoch=0;
 async function sync(){
  if(syncing||!mail.status().connected)return;
  const gen=epoch;syncing=true;db.attempt=stamp();
  try{
   const result=await mail.sync();
   if(gen!==epoch)return;
   db.mail=mergeMail(db.mail,result);db.synced=stamp();db.error='';
  }catch{if(gen===epoch)db.error='Could not read Gmail. Check the connection and reconnect if needed. Saved results may be outdated.'}
  finally{syncing=false;save()}
 }
 async function check(){
  if(checking)return;
  checking=true;db.checked=stamp();
  try{
   const result=await scan();
   db.notices=result.map(x=>({...x,kind:'notice',status:x.when?'Check notice':'Review'}));db.problem='';
  }catch{db.problem='Notice refresh failed. Previous results may be outdated.'}
  finally{checking=false;save()}
 }
 function tick(){
  if(mail.status().connected&&(!db.attempt||Date.now()-Date.parse(db.attempt)>=15*60000))void sync().catch(()=>{});
 }
 function reminder(){
  const now=Date.now();
  db.alerted=(db.alerted||[]).filter(a=>a.until>now);
  const row=items().find(x=>x.group==='Upcoming'&&x.timed&&Date.parse(x.when)-now<=1800000&&!db.alerted.some(a=>a.id===x.id&&a.when===x.when));
  if(!row)return '';
  db.alerted.push({id:row.id,when:row.when,until:Date.parse(row.when)});save();
  return row.category+' at '+new Date(row.when).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})+' IST. Open RoleScout to check the details.';
 }
 async function handle(action,b={}){
  switch(action){
   case 'state':break;
   case 'configure':await mail.configure(b);break;
   case 'connect':return {url:await mail.connect()};
   case 'disconnect':epoch++;try{await mail.disconnect()}finally{db.mail=[];db.synced=null;db.attempt=null;db.error='';db.alerted=[];save()}break;
   case 'refresh':await Promise.all([sync(),check()]);break;
   case 'sync':await sync();break;
   case 'save':{
    const title=String(b.title||'').trim().slice(0,180);
    const when=cleanWhen(b.when);
    if(!title||!types.includes(b.category)||!when)throw Error('Provide a title, category and valid date.');
    const list=b.id?[db.manual,db.mail].find(a=>a.some(r=>r.id===b.id)):db.manual;
    if(!list)throw Error('Event not found');
    let row=list.find(r=>r.id===b.id);
    if(!row){row={id:randomUUID(),kind:'manual',source:'Added by you'};list.push(row)}
    Object.assign(row,{title,when,category:b.category,note:String(b.note||'').slice(0,500),status:'Scheduled'});
    save();break;
   }
   case 'cancel':{
    const row=[...db.mail,...db.manual].find(x=>x.id===b.id);
    if(!row)throw Error('Event not found');
    row.status='Cancelled';save();break;
   }
   default:throw Error('Unknown agenda request');
  }
  const {configured,connected}=mail.status();
  return {items:items(),syncing,checking,configured,connected,synced:db.synced,checked:db.checked,error:db.error,problem:db.problem};
 }
 return {handle,tick,reminder,check,async callback(url){await mail.callback(url);void sync().catch(()=>{})}};
}
