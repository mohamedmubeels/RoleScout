import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {trackerCSV,listingKey} from './tracker.mjs';
import {buildIndex,ingest} from './agents.mjs';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rolescout-desktop-'));
process.env.ROLESCOUT_TEST='1';
process.env.ROLESCOUT_STORE=path.join(dir,'jobs.json');
process.env.PORT='18792';
const {server,screen}=await import('./server.mjs');
const job={company:'Example',title:'AI intern',sourceType:'manual',url:'https://example.org/open',description:'Paid internship',status:'Review'};
test('spreadsheet export handles formulas, commas, quotes and private fields',()=>{
 const csv=trackerCSV([{...job,company:'  =1+1',title:'A, "B"',evidence:'PRIVATE',recipient:'PRIVATE',checked:'2026-12-29T19:30:00Z'}],screen);
 assert.ok(csv.includes("'=1+1"));assert.ok(csv.includes('"A, ""B"""'));
 assert.ok(csv.includes('2026-12-30'));assert.ok(!csv.includes('PRIVATE'));
 assert.equal(csv.split('\r\n').length,3);
});
test('shared application hubs retain distinct titles but ATS links ignore tracking',()=>{
 assert.notEqual(listingKey(job),listingKey({...job,title:'Research Intern'}));
 assert.equal(listingKey(job),listingKey({...job,url:job.url+'?utm_source=abc',title:' AI  INTERN '}));
 const lever={...job,url:'https://jobs.lever.co/demo/123'};
 assert.equal(listingKey(lever),listingKey({...lever,title:'new',url:lever.url+'/apply'}));
});
test('an employer changing destination or deadline invalidates an approval',()=>{
 for(const patch of [{url:'https://example.org/replaced'},{deadline:'2030-01-01'},{employment:'Contract'}]){
  const original={...job,sourceType:'lever',key:'lever:fixture:1'};
  const jobs=[{...original,verified:true,status:'Approved',evidence:'Checked'}];
  ingest(jobs,buildIndex(jobs),[{...original,...patch}],screen);
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].status,'Review');
  assert.equal(jobs[0].verified,false);
 }
});
test('dashboard, private store, import replay and CSV endpoint',async()=>{
 await new Promise((ok,fail)=>server.once('error',fail).listen(18792,'127.0.0.1',ok));
 const origin='http://127.0.0.1:18792';
 try{
  assert.match(await (await fetch(origin)).text(),/desktop.js/);
  assert.match(await (await fetch(origin)).text(),/glass\.css/);
  assert.match(await (await fetch(origin+'/glass.css')).text(),/prefers-reduced-motion/);
  const jobs=[job,{...job,title:'Research Intern'},job];
  for(let i=0;i<2;i++){
    const response=await fetch(origin+'/api/import',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({jobs})});
    assert.equal((await response.json()).metrics.total,2);
  }
  const res=await fetch(origin+'/api/jobs.csv');
  assert.match(res.headers.get('content-type'),/text\/csv/);
  assert.equal((await res.text()).trim().split('\n').length,3);
  assert.equal((await fetch(origin+'/api/health')).status,200);
  const filter=async kind=>(await (await fetch(origin+'/api/filters',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({kind,pay:'All'})})).json()).metrics.total;
  assert.equal(await filter('Research internship'),1);
  assert.equal(await filter('All'),2);
 }finally{
  await new Promise(ok=>server.close(ok));
  if(fs.existsSync(process.env.ROLESCOUT_STORE))fs.unlinkSync(process.env.ROLESCOUT_STORE);
  fs.rmdirSync(dir);
 }
});
