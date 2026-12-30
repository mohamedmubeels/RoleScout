import {canonicalKey} from './agents.mjs';
export function day(d=new Date()){return new Date(+d+19800000).toISOString().slice(0,10)}
export function progress(jobs,now=new Date()){
 const today=day(now),seen=new Set(),receipts=new Set();let ready=0;
 for(const j of jobs){
 if(!j.receipt){if(j.status==='Approved'&&j.verified&&!j.closed)ready++;continue}
 if(j.receipt.date!==today)continue;
 const k=canonicalKey(j.url),ref=j.receipt.ref.trim().toLowerCase();
 if(!ref||receipts.has(ref)||seen.has(k))continue;
 seen.add(k);receipts.add(ref)}
 return {today,target:100,recorded:seen.size,remaining:Math.max(0,100-seen.size),ready}}
export function record(jobs,j,ref,date){
 ref=String(ref||'').trim();if(j.status!=='Approved'||j.receipt)throw Error('Already recorded or not approved');
 if(ref.length<5||ref.length>250||!date||!/^\d{4}-\d\d-\d\d$/.test(date)||date>day()||new Date(date).toISOString().slice(0,10)!==date)throw Error('Enter the submission date and unique employer confirmation reference');
 if(jobs.some(x=>x.receipt&&(x.receipt.ref.toLowerCase()===ref.toLowerCase()||canonicalKey(x.url)===canonicalKey(j.url))))throw Error('Duplicate application or receipt');
 j.receipt={ref,date,logged:new Date().toISOString()}}
