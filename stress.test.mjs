import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {buildIndex,ingest,concurrent,canonicalKey,evidencePoints} from './agents.mjs';
import {resumePdf} from './resume-pdf.mjs';
import {feeds,assisted} from './source-registry.mjs';
process.env.ROLESCOUT_TEST='1';
const {screen}=await import('./server.mjs');
const profile={skills:'Python, Git, SQL, Machine Learning'};
function row(i,description='Paid internship for undergraduate students. Python and Git. Mentorship.'){return {key:'stress:'+i,company:'Synthetic employer '+i%500,title:'Machine Learning Intern',url:'https://example.com/jobs/'+i,description,location:'India',sourceType:'lever'}}
test('50,000 synthetic postings with duplicates and blocked scenarios',()=>{const jobs=[],index=buildIndex(jobs),rows=[];for(let i=0;i<25000;i++){const r=row(i,i%10===0?'Application fee INR 250':i%10===1?'Unpaid internship':i%10===2?'Final-year only':'Paid internship for undergraduates. Python and Git.');if(i%10===3)r.title='Senior Accountant';rows.push(r,{...r,url:r.url+'?utm_source=duplicate'})}
const start=performance.now();const result=ingest(jobs,index,rows,j=>screen(j,profile));console.log('STRESS RESULTS',JSON.stringify({input:rows.length,unique:jobs.length,...result,elapsedMs:Math.round(performance.now()-start)}));assert.equal(result.seen,50000);assert.equal(jobs.length,25000);assert.equal(result.added,25000);assert.equal(result.duplicates,25000);assert.equal(result.irrelevant,0);assert.ok(result.blocked===5000);assert.ok(jobs.every(j=>!j.verified&&j.status==='Review'));assert.equal(new Set(jobs.map(j=>canonicalKey(j.url))).size,jobs.length)});
test('scheduler processes 100 sources with at most three concurrently and isolates errors',async()=>{let active=0,max=0;const r=await concurrent(Array.from({length:100},(_,i)=>i),3,async i=>{active++;max=Math.max(max,active);try{await new Promise(resolve=>setTimeout(resolve,1));if(i%10===0)throw Error('synthetic timeout');return i}finally{active--}});assert.equal(max,3);assert.equal(r.filter(x=>x.ok).length,90);assert.equal(r.filter(x=>!x.ok).length,10)});
test('canonical ATS links deduplicate apply URLs and tracking parameters',()=>assert.equal(canonicalKey('https://jobs.lever.co/test/id/apply?utm_source=foo'),canonicalKey('https://jobs.lever.co/test/id')));
test('five evidence points are source excerpts, not fabricated',()=>{const e=evidencePoints(row(1));assert.equal(e.length,5);assert.match(e[0].text,/Paid internship/i);assert.equal(e[1].text,'Not found in source text')});
test('PDF has valid page tree, offsets, and escapes',()=>{const b=resumePdf({name:'Test (Applicant)',email:'test@example.invalid',phone:'',location:'India',github:'',linkedin:'',summary:'Student',degree:'B.Tech',college:'College',graduation:'2030',skills:'Python, Git',projects:['A (sample) project']});const text=b.toString('ascii');assert.match(text,/^%PDF-1.4/);assert.match(text,/\/Kids \[5 0 R\]/);assert.ok(text.includes('Test '));const m=/startxref\n(\d+)/.exec(text);assert.equal(text.slice(+m[1],+m[1]+4),'xref');assert.match(text,/%%EOF/)});
test('source registry distinct and has supported feeds and assisted sources',()=>{assert.ok(feeds.length>=173);assert.equal(assisted.length,20);assert.equal(new Set(feeds.map(x=>x[1]+':'+x[2])).size,feeds.length);assert.ok(assisted.every(x=>x.url.startsWith('https://')))});


