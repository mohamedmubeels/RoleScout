import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseMessage,createMail} from './mail.mjs';
const encode=s=>Buffer.from(s).toString('base64url');
function message(subject, text, ics){
 const parts=[{mimeType:'text/plain',body:{data:encode(text)}}];
 if(ics)parts.push({mimeType:'text/calendar',body:{data:encode(ics)}});
 return {id:'abc',threadId:'abcd',payload:{headers:[{name:'Subject',value:subject}],parts}};
}
test('calendar invites override plain text and preserve time zone',()=>{
 const row=parseMessage(message('Interview with Acme','Dec 30, 2026 at 2 PM IST','DTSTART;TZID=Asia/Kolkata:20270104T093000'));
 assert.equal(row.when,'2027-01-04T09:30:00+05:30');
 assert.equal(row.status,'Scheduled');
 assert.equal(parseMessage(message('Interview','', 'DTSTART:20270209T160000Z')).when,'2027-02-09T16:00:00Z');
 assert.equal(parseMessage(message('Interview','', 'DTSTART;TZID=Europe/Paris:20270209T160000')).status,'Review');
 assert.equal(parseMessage(message('Interview','', 'METHOD:CANCEL\r\nDTSTART:20270209T160000Z')).status,'Cancelled');
});
test('plain text dates, noon, midnight and ambiguous new times',()=>{
 const parse=t=>parseMessage(message('TCS NQT assessment',t));
 assert.equal(parse('4 January 2027 at 12:15 AM IST').when,'2027-01-04T00:15:00+05:30');
 assert.equal(parse('2027-01-12 at 12 PM IST').when,'2027-01-12T12:00:00+05:30');
 assert.equal(parse('10 Jan 2027 at 4:30 PM').when,'');
 assert.equal(parse('April 1, 2027').when,'2027-04-01');
 assert.equal(parse('Exam rescheduled to 2 January 2027 at 3 PM IST').status,'Review');
 assert.equal(parse('31 Feb 2027').when,'');
 assert.equal(parse('2027-12-01 or 2027-12-02').when,'');
 assert.equal(parse('Sunday test').status,'Review');
 assert.equal(parse('2027-12-01 at 3 PM to 5 PM IST').when,'');
 assert.equal(parseMessage(message('Application','We regret to inform you')).status,'Rejected');
 assert.equal(parseMessage(message('Internship offer','Congratulations')).status,'Offer');
});
test('read-only Google login, state, PKCE, limited sync, refresh and logout with mock network',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mail-qa-'));
 t.after(()=>{for(const file of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,file));fs.rmdirSync(dir)});
 let login,refreshes=0;
 const origin='http://127.0.0.1:8790';
 const fetcher=async (url,options)=>{
  const ok=data=>({ok:true,json:async()=>data});
  if(url.endsWith('/token')){
   if(options.body.has('code_verifier'))assert.equal(createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'),login.get('code_challenge'));
   else refreshes++;
   return ok({refresh_token:'example',access_token:'abc',expires_in:3600,scope:'https://www.googleapis.com/auth/gmail.readonly'});
  }
  if(url.endsWith('/revoke'))return ok({});
  assert.equal(options.headers.Authorization,'Bearer abc');
  if(url.includes('maxResults'))return ok({messages:[{id:'abc'},{id:'def'}]});
  const newer=url.includes('/abc?');
  return ok({...message(newer?'Interview cancelled':'Interview','4 January 2027 at 12:15 AM IST'),id:newer?'abc':'def',internalDate:newer?2:1});
 };
 const mail=createMail(dir,origin,fetcher,v=>v);
 assert.equal(mail.status().configured,false);
 assert.throws(()=>mail.configure({web:{}}));
 const conf={installed:{client_id:'sample.apps.googleusercontent.com',client_secret:'sample_secret'}};
 assert.equal(mail.configure(conf).configured,true);
 const url=await mail.connect();
 assert.ok(!url.includes('sample_secret'));
 login=new URL(url).searchParams;
 assert.equal(login.get('scope'),'https://www.googleapis.com/auth/gmail.readonly');
 const cb=new URL(login.get('redirect_uri'));cb.searchParams.set('code','abc');
 await assert.rejects(mail.callback(cb));
 cb.searchParams.set('state',login.get('state'));
 await mail.callback(cb);
 await assert.rejects(mail.callback(cb));
 assert.equal(mail.status().connected,true);
 assert.throws(()=>mail.configure(conf));
 const later=createMail(dir,origin,fetcher,v=>v);
 const rows=await later.sync();
 assert.equal(refreshes,1);assert.deepEqual(rows.map(x=>x.status),['Scheduled','Cancelled']);
 assert.ok(!JSON.stringify(rows).includes('12:15 AM'));
 await later.disconnect();
 assert.equal(later.status().connected,false);
 await assert.rejects(later.sync());
});
