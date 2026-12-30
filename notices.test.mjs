import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNotices,scanNotices} from './notices.mjs';
const day='2026-12-30';
test('UPSC exam date stays distinct from closed registration',()=>{
 const page='Active Examinations <tr><td><a href="/active-examinations/test/">Combined Defence Services</a></td><td>04</td><td>11 Apr 2027</td><td>24 Dec 2026, 06:00 PM</td></tr>';
 const rows=parseNotices('upsc',page,day);
 assert.equal(rows[1].when,'2027-04-11');
 assert.match(rows[1].note,/Registration has passed/);
 assert.equal(parseNotices('upsc',page,'2027-04-12').length,1);
});
test('NQT closed cycle has no scheduled slot and competition retains source zone',()=>{
 const [nqt]=parseNotices('nqt','NQT Hiring Registration Status: Closed Test Date: 20 January 2027',day);
 assert.equal(nqt.when,'');
 assert.match(nqt.note,/closed/);
 const [cup]=parseNotices('cup','Imagine Cup Applications close at 11:59 p.m. CST on February 28, 2027.',day);
 assert.equal(cup.when,'2027-02-28');
 assert.match(cup.note,/CST/);
});
test('Army links limited to official host and deduplicated',()=>{
 const page='Officers Selection <a href="https://example.org/Portal/a.pdf">Fake</a><a href="/Portal/a.pdf">TES</a><a href="/Portal/a.pdf">TES</a>';
 const rows=parseNotices('officer',page,day);
 assert.equal(rows.length,2);
 assert.equal(rows[1].url,'https://joinindianarmy.nic.in/Portal/a.pdf');
});
test('DRDO ignores results and impossible dates',()=>{
 const row=(name,date)=>'<li>End Date '+date+' <a href="/drdo/offerings/vacancies/paid" aria-label="View More '+name+'">View More</a></li>';
 const page='Vacancies '+row('Selected internship list','10/03/2027')+row('JRF','31/02/2027');
 assert.equal(parseNotices('drdo',page,day).length,1);
 assert.equal(parseNotices('drdo',page+row('Paid internship','01/02/2027'),day)[1].when,'2027-02-01');
});
test('Blocked pages remain visible as undated failed sources',async()=>{
 const rows=await scanNotices({fetcher:async()=>new Response('Access denied',{status:403})});
 assert.equal(rows.length,11);
 assert.ok(rows.every(row=>row.health==='Failed'&&!row.when&&row.url.startsWith('https://')));
});
