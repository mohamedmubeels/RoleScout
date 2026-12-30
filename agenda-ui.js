// Local agenda. Only static layout is HTML. All external fields use textContent.
(()=>{
 const q=s=>document.querySelector(s);
 const panel=e('section',undefined,'page');panel.id='agenda';panel.hidden=true;
 panel.innerHTML=`
 <section class="agenda-head panel"><div><div class="eyebrow">Career calendar · India time</div>
 <h2>What's coming up</h2><p>Check interview changes, hiring tests, defence notices and competitions in one place.</p></div>
 <div class="actions"><button id="new-event">+ Add event</button><button class="primary" id="sync-all">Refresh updates</button></div></section>
 <div id="agenda-counts"></div>
 <div class="agenda-layout"><article class="panel">
 <div class="tabs" id="views"></div>
 <div class="filters"><input id="find-event" type="search" aria-label="Search updates" placeholder="Search TCS, Army, internship…"><select aria-label="Category" id="category"><option>All</option><option>Interview</option><option>Exam</option><option>Hackathon</option><option>Defence</option><option>Reply</option></select></div>
 <div id="agenda-list"></div></article>
 <div><article class="panel"><div class="section-head"><h2>Gmail</h2><span id="mail-badge" class="badge"></span></div>
 <p id="mail-info"></p><div id="mail-controls" class="actions"></div><p id="mail-msg" role="status"></p></article>
 <article class="panel"><h2>Official notices</h2><p id="notices-info"></p>
 <p>Open each notice to check eligibility, fees and dates. A competition does not guarantee an internship.</p>
 <p>Morning search refreshes notices with jobs. Failed sources may still have openings.</p></article>
 <article class="panel"><h2>Reminders</h2><p>Leave the Windows tray app running for an alert within 30 minutes of a timed event. Events less than an hour apart are flagged. Check the original invitation before joining.</p></article></div></div>`;
 q('main').append(panel);
 const menu=btn('Inbox & schedule',()=>open('Upcoming'),'');
 const svg=q('nav [data-page=activity] svg').cloneNode(true);
 svg.firstChild.setAttribute('d','M3 5h18v16H3z M3 10h18 M8 3v5 M16 3v5 M8 15h2 M14 15h2');
 menu.prepend(svg);menu.dataset.page='agenda';q('nav [data-page=jobs]').after(menu);
 const box=e('article',undefined,'panel schedule-strip');
 const preview=e('div');box.append(preview,btn('View schedule',()=>open('Upcoming')),btn('Exams & events',()=>open('Notices')));
 $('preferences').before(box);
 const syncBox=()=>box.hidden=$('overview').hidden;
 new MutationObserver(syncBox).observe($('overview'),{attributes:true,attributeFilter:['hidden']});syncBox();
 let data,view='Upcoming',serial=0;
 const fmt=when=>!when?'Date not confirmed':new Date(when).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',...(when.length>10?{hour:'numeric',minute:'2-digit'}:{})});
 const views=['Upcoming','Notices','Inbox','Review','History'];
 function filtered(v){return (data?.items||[]).filter(x=>v==='Notices'?x.kind==='notice':v==='Inbox'?x.kind==='mail':v==='History'?['Archive','Past'].includes(x.group):x.group===v&&(v!=='Review'||x.kind!=='notice'))}
 function open(v){view=v;switchPage('agenda');$('heading').textContent='Inbox & schedule';$('category').value='All';$('find-event').value='';if(v==='Notices'&&!data?.checked)$('sync-all').click();else load()}
 async function load(action='',body){
  const n=++serial;
  try{
   const result=await request('agenda'+(action?'/'+action:''),action?body||{}:undefined);
   if(n!==serial&&!action)return;
   data=result;paint();
  }catch(err){$('mail-msg').textContent=err.message;tell(err.message)}
 }
 function draw(){
  $('views').replaceChildren(...views.map(name=>{
   const b=btn(name,()=>{view=name;draw()},name===view?'active':'');
   b.setAttribute('aria-pressed',String(name===view));return b;
  }));
  const list=$('agenda-list');list.replaceChildren();
  const term=$('find-event').value.trim().toLowerCase(),type=$('category').value;
  let rows=filtered(view).filter(r=>(type==='All'||r.category===type)&&[r.title,r.note,r.source].join(' ').toLowerCase().includes(term));
  if(view==='Inbox'||view==='Review')rows.sort((a,b)=>(b.receivedAt||0)-(a.receivedAt||0));
  if(!rows.length)list.append(e('p',term||type!=='All'?'No matching updates. Clear the search or change the category.':view==='Upcoming'?'No upcoming dates yet. Refresh updates, connect Gmail or add an interview. Check Notices for undated opportunities.':view==='Notices'?'Choose Refresh updates to check official sites.':view==='Inbox'&&!data.connected?'Connect Gmail to see recruiter replies.':'No updates in this view.','empty'));
  let limit=0;
  function more(){
   for(const row of rows.slice(limit,limit+40)){
    const card=e('section',undefined,'agenda-row'),meta=e('div',undefined,'agenda-tags');
    meta.append(badge(row.category),badge(row.kind==='notice'?(row.health==='Failed'?'Check failed':'Public notice'):row.status,row.health==='Failed'||row.status==='Cancelled'?'bad':row.status==='Review'?'warn':'good'));
    if(row.conflict)meta.append(badge('Starts within 1 hour of another event','warn'));
    const info=e('div');info.append(meta,e('h3',row.title),e('small',row.source,'muted'),e('p',row.note));
    const dateBox=e('div',fmt(row.when),'agenda-time');
    if(row.timed)dateBox.append(e('small','IST'));
    const actions=e('div',undefined,'actions');
    if(row.url&&row.url.startsWith('https://'))actions.append(link(row.kind==='mail'?'Open Gmail':'Official page',row.url));
    if(row.kind!=='notice'&&row.status!=='Superseded'){
     actions.append(btn('Edit',()=>edit(row),'subtle'));
     if(row.status!=='Cancelled')actions.append(btn('Cancel locally',async()=>{if(confirm('Remove this item from your upcoming schedule? This does not send a reply.'))await load('cancel',{id:row.id})},'subtle'));
    }
    if(row.kind==='notice')actions.append(btn('Add reminder',()=>edit({...row,id:undefined,when:''}),'subtle'));
    if(row.timed&&row.group==='Upcoming')actions.append(btn('Calendar file',()=>ics(row),'subtle'));
    info.append(actions);card.append(dateBox,info);list.append(card);
   }
   limit+=40;
   if(limit<rows.length){const next=btn('Show more',()=>{next.remove();more()});list.append(next)}
  }
  more();
 }
 function ics(row){
  const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const escape=s=>s.replace(/\\/g,'\\\\').replace(/[\r\n]/g,' ').replace(/[,;]/g,c=>'\\'+c);
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//RoleScout//EN','BEGIN:VEVENT','UID:'+row.id+'@rolescout.local','DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(row.when),'SUMMARY:'+escape(row.title),'END:VEVENT','END:VCALENDAR',''];
  download('RoleScout-event.ics',lines.join('\r\n'),'text/calendar');
 }
 function edit(row={}){
  const root=dialog(row.id?'Update schedule':'Add to schedule'),form=e('form');
  form.innerHTML=`<label>Title<input name="title" required maxlength="180"></label><label>Category<select name="category"><option>Interview</option><option>Exam</option><option>Hackathon</option><option>Defence</option><option>Reply</option></select></label><label>Start in India time<input name="when" type="datetime-local" required></label><label>Notes<textarea name="note" rows="3" maxlength="500"></textarea></label><button class="primary">Save event</button><small>Local only. This will not send a reply or change the organizer's calendar.</small>`;
  for(const key of ['title','category','note'])if(row[key])form.elements[key].value=row[key];
  if(row.timed&&row.when)form.elements.when.value=new Date(Date.parse(row.when)+19800000).toISOString().slice(0,16);
  form.onsubmit=async ev=>{
   ev.preventDefault();const b=Object.fromEntries(new FormData(form));
   try{await request('agenda/save',{...b,id:row.id,when:b.when+':00+05:30'});$('details').close();open('Upcoming')}catch(err){form.querySelector('small').textContent=err.message}
  };
  root.append(form);
 }
 function setup(){
  const root=dialog('Connect Gmail securely');
  root.append(e('p','This desktop app needs its own Google authorization. Your ChatGPT connection stays separate.'),link('Open Google Cloud console','https://console.cloud.google.com/apis/library/gmail.googleapis.com'),e('p','Enable Gmail API. Configure Google Auth Platform for your account, add yourself as a test user if required, then create a Desktop app OAuth client. Download the client JSON and choose it below. Never enter a Gmail password here.'));
  const input=e('input');input.type='file';input.accept='.json';input.setAttribute('aria-label','Google desktop OAuth client JSON');
  const note=e('p','The file stays on this device. Granting Gmail read-only access allows reading the mailbox. RoleScout searches recruitment messages and does not send mail.');
  input.onchange=async()=>{
   try{const file=input.files[0];if(!file||file.size>65536)throw Error('Choose a small Desktop OAuth JSON file.');
    const json=JSON.parse(await file.text());await request('agenda/configure',json);$('details').close();await load()
   }catch{note.textContent='Could not import. Use the downloaded Google Desktop OAuth client JSON.'}
  };root.append(input,note);
 }
 async function connect(){
  try{const {url}=await request('agenda/connect',{});if(new URL(url).origin!=='https://accounts.google.com')throw Error('Invalid sign-in URL');
   $('mail-msg').replaceChildren(link('Continue to Google sign-in',url));window.open(url,'_blank','noopener,noreferrer');
  }catch(err){tell(err.message)}
 }
 function paint(){
  const first=filtered('Upcoming').find(x=>x.kind!=='notice')||filtered('Upcoming')[0];preview.replaceChildren(e('strong',first?first.title:'Your schedule'),e('small',first?fmt(first.when)+' · '+first.category+(first.kind==='notice'?' · Public notice':''):'Interviews, defence jobs, hiring exams and hackathons'));
  $('agenda-counts').replaceChildren(...views.slice(0,4).map(v=>btn(v+'  ·  '+filtered(v).length,()=>{view=v;$('category').value='All';$('find-event').value='';draw()},'')));
  $('mail-badge').textContent=data.connected?'Linked':'Offline';
  $('mail-badge').className='badge '+(data.connected?'good':'');
  $('mail-info').textContent=data.connected?'Checks up to 50 matching emails from the last 45 days every 15 minutes while running. Last sync · '+fmt(data.synced):'Read-only recruiter updates. Connect your account once to start automatic checks.';
  const controls=$('mail-controls');controls.replaceChildren();
  if(data.connected)controls.append(btn('Sync inbox',()=>load('sync')),btn('Disconnect',async()=>{if(confirm('Disconnect and clear locally cached mail events?')){await load('disconnect');await load()}},'subtle'));
  else controls.append(btn(data.configured?'Connect Gmail':'Set up Gmail',data.configured?connect:setup,'primary'));
  $('mail-msg').textContent=data.error||data.problem||(data.syncing?'Syncing Gmail…':'');
  $('notices-info').textContent=data.checked?'Last check · '+fmt(data.checked)+' IST. '+filtered('Notices').filter(x=>x.health==='Failed').length+' failed checks.':'Refresh to check official sources.';
  draw()
 }
 $('new-event').onclick=()=>edit();
 $('sync-all').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;b.textContent='Checking…';try{await load('refresh')}finally{b.disabled=false;b.textContent='Refresh updates'}};
 $('find-event').oninput=draw;$('category').onchange=draw;
 load();window.addEventListener('focus',()=>{if(!$('sync-all').disabled)load()});
 setInterval(()=>{if(!$('sync-all').disabled&&!document.hidden)load()},60000);
})();
