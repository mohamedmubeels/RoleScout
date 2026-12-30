// Fixed official pages only. Never follow a notice link during discovery.
import { createHash } from 'node:crypto';
const sources = [
 ['officer','Defence','Indian Army','Officer entry notices','https://joinindianarmy.nic.in/officers-notifications.htm',/officers selection/i],
 ['rally','Defence','Indian Army','JCO and Agniveer recruitment','https://joinindianarmy.nic.in/whats_new_jco_or_agniveer.htm',/agniveer selection/i],
 ['upsc','Defence','UPSC','Defence entrance examinations','https://www.upsc.gov.in/active-examinations/',/active examinations/i],
 ['drdo','Defence','DRDO','Research jobs and internships','https://www.drdo.gov.in/drdo/offerings/vacancies',/vacancies/i],
 ['nqt','Exam','TCS','All India NQT · Ninja, Digital and Prime','https://www.tcs.com/careers/india/tcs-all-india-nqt-hiring',/nqt hiring/i],
 ['tcs','Exam','TCS','Entry-level hiring drives','https://www.tcs.com/careers/india/entry-level',/entry level/i],
 ['wipro','Exam','Wipro','Early careers and assessments','https://careers.wipro.com/content/Early-Careers/?locale=en_in',/early careers/i],
 ['code','Hackathon','TCS','CodeVita coding competition','https://codevita.tcsapps.com/',/CodeVita/i],
 ['infy','Hackathon','Infosys','HackWithInfy','https://www.infosys.com/careers/hackwithinfy.html',/hackwithinfy/i],
 ['cup','Hackathon','Microsoft','Imagine Cup · startup competition','https://imaginecup.microsoft.com/en-US/Support/FAQ',/Imagine Cup/i],
 ['jpm','Hackathon','JPMorgan Chase','Tech for Social Good hackathons','https://www.jpmorganchase.com/careers/explore-opportunities/programs/tfsg-hackathons',/hackathons/i]
];
const clean = s=>s.replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
const todayIST=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
function parseDate(text=''){
 const parts=text.trim().replace(/^([a-z]+) (\d{1,2}),/i,'$2 $1').match(/^(\d{1,2})[ /-]([a-z]+|\d{1,2})[ /-](20\d\d)\b/i);
 if(!parts)return '';
 const [,day,name,year]=parts;
 const month=Number(name)||'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(name.slice(0,3).toLowerCase())+1;
 if(!month)return '';
 const iso=[year,String(month).padStart(2,'0'),day.padStart(2,'0')].join('-');
 return !Number.isNaN(Date.parse(iso))&&new Date(iso).toISOString().startsWith(iso)?iso:'';
}
function link(href,base){
 try{
  const url=new URL(href.replaceAll('&amp;','&'),base);
  if(!/^https?:$/.test(url.protocol)||url.host!==new URL(base).host||url.username||url.password)return '';
  url.protocol='https:';
  return url.href;
 }catch{return ''}
}
function notice([key,category,source,title,url],note,when='',health='Reachable'){
 const id=key+'-'+createHash('sha256').update(url).digest('hex').slice(0,16);
 return {id,title,category,url,source,when,note,health};
}
export function parseNotices(key,html,today=todayIST()){
 const site=sources.find(s=>s[0]===key);
 const [,category,source,title,base,pattern]=site;
 const page=html.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/\s+/g,' ');
 const text=clean(page);
 if(!pattern.test(text)||/verify you are human|access denied|request blocked/i.test(text.slice(0,150)))throw Error('Page unavailable or format changed');
 let note='Check the current recruitment cycle and qualifications on the official page.',when='';
 const rows=new Map();
 const add=(href,name,details,date='')=>{
  const url=link(href,base);
  if(url&&name&&(!date||date>=today)&&rows.size<20)
   rows.set(url,notice([key,category,source,name.slice(0,180),url],details,date));
 };
 if(key==='upsc'){
  for(const [row] of page.matchAll(/<tr\b[^>]*>.*?<\/tr>/gi)){
   const cells=[...row.matchAll(/<td\b[^>]*>(.*?)<\/td>/gi)].map(m=>clean(m[1]));
   const href=row.match(/href=["'](\/active-examinations\/[^"']+)["']/i)?.[1];
   if(!href||!/(national defence academy|combined defence services|central armed police)/i.test(cells[0]))continue;
   const date=parseDate(cells[2]),close=parseDate(cells[3]);
   if(date)add(href,cells[0],'Exam date. '+(close?(close<today?'Registration has passed. Check any official extensions.':'Application deadline on index '+close+'. Check any revisions.'):'Check registration separately.'),date);
  }
 }else if(key==='drdo'){
  for(const [li] of page.matchAll(/<li\b[^>]*>.*?<\/li>/gi)){
   const name=li.match(/aria-label="View More ([^"]+)"/i)?.[1];
   const href=li.match(/href="([^"]*\/offerings\/vacancies\/[^"]+)"/i)?.[1];
   const date=parseDate(clean(li).match(/End Date\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1]);
   if(href&&date&&name&&/internship|apprentice|fellow|JRF|scientist|engineer/i.test(name)&&!/retired|selected|results?|shortlist|merit list|waitlist|cancel/i.test(name))
    add(href,clean(name),'Notice end date. Check qualifications and the application deadline in the circular.',date);
  }
 }else if(['officer','rally','tcs'].includes(key)){
  const list=key==='tcs'?page:page.split('breadcrumbsBG').pop();
  for(const [,href,label] of list.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi)){
   const name=clean(label);
   if(key==='tcs'){
    if(/\/careers\/india\/tcs-[\w-]+hiring$/i.test(href)&&!href.includes('all-india-nqt'))add(href,name,'Hiring information. Verify eligible degrees and whether registration is open.');
   }else if(/\.pdf\s*$/i.test(href)&&/\/Portal\//i.test(href)&&!/20(?:1\d|2[0-5])\b|results?|merit list|selected|waitlist/i.test(name)){
    add(href,name,'Official PDF. May be archival. Verify entry, dates, age and education requirements.');
   }
  }
 }else if(key==='nqt'){
  const status=text.match(/Registration Status\s*:?\s*(Closed|Open)\b/i)?.[1];
  const cycle=text.match(/Batch of (?:20\d\d[, &]*(?:and )?){1,5}/i)?.[0].trim();
  const date=parseDate(text.match(/Test Date\s*:?\s*(\d{1,2} [a-z]+ 20\d\d)/i)?.[1]);
  note=[cycle,status?'Registration '+status.toLowerCase()+'.':'Check registration.', 'Verify your individual slot in the invitation.'].filter(Boolean).join(' ');
  if(date>=today&&status?.toLowerCase()!=='closed'){when=date;note='Testing starts. '+note}
 }else if(key==='infy'){
  const year=text.match(/graduating in (20\d\d)/i)?.[1];
  note=(year?'Published cycle targets '+year+' graduates. ':'')+'Check internship and pre-placement interview terms.';
 }else if(key==='code'){
  const years=text.match(/complete their course in the year of ([\d, or]{4,60})/i)?.[1].match(/20\d\d/g);
  note=(years?'Course completion years listed • '+years.join(', ')+'. ':'')+'Check current registration and rounds. No guaranteed placement.';
 }else if(key==='cup'){
  const deadline=text.match(/Applications close at ([\d:. apm]+ [A-Z]+) on ([a-z]+ \d{1,2}, 20\d\d)/i);
  const date=parseDate(deadline?.[2]);
  if(date>=today){when=date;note='Submission deadline at '+deadline[1]+' on the displayed source date. Check startup and Azure requirements.'}
  else note='Verify the competition timeline, startup rules and Azure requirements.';
 }else if(key==='jpm')note='Check local editions and eligible batches. Participation does not guarantee an interview.';
 return [notice(site,note,when),...rows.values()];
}
async function readPage(url,fetcher){
 const response=await fetcher(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!response.ok)throw Error('HTTP '+response.status);
 const parts=[];let size=0;
 for await(const chunk of response.body){
  if((size+=chunk.length)>3000000)throw Error('Page too large');
  parts.push(chunk);
 }
 return Buffer.concat(parts).toString('utf8');
}
export async function scanNotices({fetcher=fetch,today=todayIST()}={}){
 const results=[];
 for(let i=0;i<sources.length;i+=4){
  const groups=await Promise.all(sources.slice(i,i+4).map(async site=>{
   try{return parseNotices(site[0],await readPage(site[4],fetcher),today)}
   catch{return [notice(site,'Could not verify this page automatically. Open the official source directly.','','Failed')]}
  }));
  results.push(...groups.flat());
 }
 return results.sort((a,b)=>(a.when||'z').localeCompare(b.when||'z'));
}

