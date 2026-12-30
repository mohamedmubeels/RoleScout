import {canonicalKey} from './agents.mjs';
import {day} from './daily.mjs';

// Shared careers pages sometimes advertise multiple distinct roles.
export function listingKey(job) {
 const url=canonicalKey(job.url);
 if(job.sourceType!=='manual'||/^(?:jobs\.lever\.co|jobs\.ashbyhq\.com|(?:job-)?boards\.greenhouse\.io)$/.test(new URL(url).hostname))return url;
 const normalize=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
 return JSON.stringify([url,normalize(job.company),normalize(job.title)]);
}
const columns='Employer,Role,Deadline,Application,Verification,Monthly pay,Location,Duration,Next check,Job ID,Listing,Last checked,Source';
function cell(value){
 let s=String(value??'').replace(/[\r\n\t]+/g,' ').trim();
 if(/^[=+@-]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function trackerCSV(jobs,screen){
 const rows=jobs.map(j=>{
  const r=screen(j);
  const status=j.closed?'Closed':r.gate==='Screen out'?'Screened out':j.verified?'Reviewed':'Needs review';
  const pay=r.compensation==='Paid'?'Pay mentioned, verify amount':r.compensation;
  const notes=[...r.reasons,...(!j.verified?['Verify employer, terms and eligibility']:[])].join(' / ');
  const checked=Date.parse(j.checked);
  return [j.company,j.title,j.deadline||'',j.receipt?j.status+' ('+j.receipt.date+')':j.status,status,pay,
    j.location,j.employment||'',notes,j.sourceType==='manual'?'':j.key?.split(':').slice(2).join(':'),j.url,
    Number.isFinite(checked)?day(new Date(checked)):'',j.sourceType].map(cell).join(',');
 });
 return '\uFEFF'+[columns,...rows].join('\r\n')+'\r\n';
}
