import {day,progress,record} from './daily.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
test('100 daily receipts and beyond, no duplicate IDs, reset in India',()=>{
const jobs=Array.from({length:105},(_,i)=>({url:'https://example.org/jobs/'+i,status:'Approved',verified:true}));
const now=new Date('2025-03-01T18:31:00Z');assert.equal(day(now),'2025-03-02');
assert.equal(progress(jobs,now).recorded,0);
for(let i=0;i<101;i++)record(jobs,jobs[i],'demo-'+i,day(now));
assert.equal(progress(jobs,now).recorded,101);assert.equal(progress(jobs,now).remaining,0);
assert.equal(progress(jobs,new Date('2025-03-02T18:31:00Z')).recorded,0);
assert.throws(()=>record(jobs,jobs[101],'demo-0',day(now)));
assert.throws(()=>record(jobs,jobs[101],'',day(now)));
});
process.env.ROLESCOUT_TEST='1';
const {screen}=await import('./server.mjs');
test('research stipend exclusions and expired listings',()=>{
assert.equal(screen({title:'Research intern',description:'3 months un-paid international internship'}).unpaid,true);
assert.equal(screen({title:'AI Intern',deadline:'2021-02-01'}).gate,'Screen out')});
