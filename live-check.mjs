// Reads public job feeds only. Never loads a user profile or submits a form.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {feeds} from './source-registry.mjs';
import {fits,defaults} from './filters.mjs';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rolescout-check-'));
const file=path.join(dir,'live.json');
process.env.ROLESCOUT_TEST='1';
process.env.ROLESCOUT_STORE=file;
const {scan,screen}=await import('./server.mjs');
try{
 const start=performance.now();
 await scan();
 const elapsedSeconds=Number(((performance.now()-start)/1000).toFixed(2));
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 const internships=data.jobs.filter(j=>fits(j,{...defaults,kind:'Internship'}));
 const tech=internships.filter(j=>screen(j).relevant);
 const sourceCounts={};
 if(process.env.ROLESCOUT_LEADS_FILE){
   const leads=tech.filter(j=>screen(j).locationFit!=='Location review'&&screen(j).gate!=='Screen out')
     .map(j=>({company:j.company,title:j.title,url:j.url,location:j.location,deadline:j.deadline,
       description:[screen(j).locationFit,screen(j).pay,'Unverified public listing. Check eligibility, current pay and application fees on the original page.'].join('. ')}));
   fs.writeFileSync(process.env.ROLESCOUT_LEADS_FILE,JSON.stringify(leads,null,2),{flag:'wx'});
 }
 for(const s of data.sources){
  const status=data.sourceHealth[s.id]?.status||'Skipped';
  const summary=sourceCounts[s.type]??={};
  summary[status]=(summary[status]||0)+1;
 }
 console.log(JSON.stringify({boards:feeds.length,elapsedSeconds,sourceCounts,
  ...data.lastRun,unique:data.jobs.length,internships:internships.length,technicalInternships:tech.length,
  indiaOrRemoteSignals:tech.filter(j=>screen(j).locationFit!=='Location review').length,
  failures:data.sources.filter(s=>data.sourceHealth[s.id]?.status==='Failed').map(s=>[s.slug,data.sourceHealth[s.id].error])},null,2));
 if(!data.lastRun.success)process.exitCode=1;
}finally{
 for(const f of [file,file+'.tmp'])if(fs.existsSync(f))fs.unlinkSync(f);
 fs.rmdirSync(dir);
}
