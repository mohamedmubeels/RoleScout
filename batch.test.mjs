import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const source=fs.readFileSync(new URL('./chrome-extension/batch.js',import.meta.url),'utf8');
function setup(){
 const saved={},ui={},counts={sent:0,applied:0},jobs=Array.from({length:150},(_,i)=>({
  id:String(i),title:'Software Intern',company:'Fixture',status:'Approved',verified:true,
  checked:new Date().toISOString(),sourceType:'lever',url:'https://jobs.lever.co/fixture/00000000-0000-0000-0000-'+String(i).padStart(12,'0')+'/apply'
 }));
 const node=()=>({items:[],append(...a){this.items.push(...a)},replaceChildren(){this.items=[]}});
 const ctx=vm.createContext({URL,document:{getElementById:id=>ui[id]??=node(),createElement:node},
 setTimeout:fn=>fn(),chrome:{storage:{local:{get:async()=>saved,set:async o=>Object.assign(saved,o)}},
 tabs:{query:async()=>[{url:'http://127.0.0.1:8790/',id:1}],create:async({url})=>({id:url}),get:async id=>({url:id,status:'complete'}),remove:async()=>{}},
 scripting:{executeScript:async()=>[]}},jobs,counts});
 vm.runInContext(source+`
 api=async(path,b)=>{
  if(path==='status'){counts.applied++;return {}}
  if(path==='state')return {daily:{remaining:100-counts.applied}};
  if(path.startsWith('state?'))return {jobs,totalPages:1};
  const j=jobs[Number(path.split('=')[1])];
  return path.startsWith('job?')?j:{approved:true,url:j.url,resumeBase64:'fixture',name:'Fixture',email:'synthetic@example.invalid'};
 };
 execute=async(id,func,url,p,mode)=>{
  if(mode==='fill')return {preview:[]};
  if(mode==='submit'){counts.sent++;return {submissionInitiated:true}}
  return !counts.unknown;
 };`,ctx);
 return {ctx,jobs,saved,ui,counts};
}
test('150 eligible roles, 100 attempts, 100 simulated receipts and no 101st click',async()=>{
 const {ctx,counts,ui}=setup();
 await ctx.load();assert.equal(ui.jobs.items.length,100);
 for(const job of ctx.jobs)await ctx.attempt(job);
 assert.deepEqual(counts,{sent:100,applied:100});
 assert.equal(await ctx.capacity(),0);
});
test('uncertain attempt locks URL across retries and never counts as applied',async()=>{
 const {ctx,jobs,counts}=setup();counts.unknown=true;
 await ctx.attempt(jobs[0]);await ctx.attempt(jobs[0]);
 assert.deepEqual(counts,{sent:1,applied:0,unknown:true});assert.equal(await ctx.capacity(),99);
});
test('exclude wrong host, stale, unapproved, closed, unverified and completed roles',()=>{
 const {ctx,jobs}=setup();
 for(const patch of [{url:jobs[0].url.replace('lever.co','lever.co.invalid')},{checked:'2020-01-01'},{status:'Review'},{closed:true},{verified:false},{receipt:{}}])
 assert.equal(ctx.eligible({...jobs[0],...patch}),false);
});
