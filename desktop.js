// Runs after the dashboard. No third-party scripts or credentials.
(()=>{
 const workbench=document.createElement('article');
 workbench.className='panel';
 const section=document.createElement('div');
 section.className='section-head';
 const title=document.createElement('h2');
 title.textContent='Workspace tools';
 const actions=document.createElement('div');
 actions.className='actions';
 const control=(label,fn)=>{
  const button=document.createElement('button');
  button.type='button';button.className='secondary';button.textContent=label;
  button.onclick=fn;actions.append(button);
 };
 const open=url=>window.open(url,'_blank','noopener,noreferrer');
 control('Download tracker CSV',()=>open('/api/jobs.csv'));
 control('Open Google Sheet',()=>{
   const saved=localStorage.getItem('sheet');
   if(saved&&/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+\/edit$/.test(saved))open(saved);
   else configure();
 });
 function configure(){
   const url=prompt('Paste your Google Sheets link. This saves a shortcut only. Clear it to remove.',localStorage.getItem('sheet')||'');
   if(url===null)return;
   if(!url.trim()){localStorage.removeItem('sheet');return}
   const match=/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)(?:\/|$)/.exec(url.trim());
   if(!match){alert('Use a Google Sheets document URL.');return}
   localStorage.setItem('sheet','https://docs.google.com/spreadsheets/d/'+match[1]+'/edit');
   alert('Saved locally. Use Open Google Sheet to view your tracker.');
 }
 control('Set sheet link',configure);
 control('Import jobs',()=>document.getElementById('import-file').click());
 section.append(title,actions);
 const help=document.createElement('p');help.className='muted';
 help.textContent='CSV includes all job stages and excludes your profile. Import it into a new tab in Sheets to preserve your notes. The Google Sheet shortcut does not sync automatically.';
 workbench.append(section,help);
 document.getElementById('daily').after(workbench);
})();
// The host serves this after app.js. Reuse existing controls and event handlers.
(()=>{
 const by=id=>document.getElementById(id);
 const q=s=>document.querySelector(s);
 const paths=[
 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 'M3 7h18v13H3z M8 7V4h8v3 M3 12q9 4 18 0 M12 12v4',
 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
 'M3 11a9 9 0 1 1 2 7 M3 4v7h6 M12 7v5l4 2',
 'M17 17l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
 'M21 3L3 10l8 3 3 8z M11 13L21 3',
 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12l3 3 5-6'
 ];
 function icon(i){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[i]);svg.append(p);return svg;
 }
 q('.brand small').textContent='Desktop 3.3.0';
 q('.logo').replaceChildren(icon(6));
 q('.top .eyebrow').textContent=new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Kolkata'}).format(new Date());
 const hero=q('.hero');
 by('preferences').before(hero,by('stats'));
 q('.hero .eyebrow').textContent='Morning search';
 by('agent-title').textContent='Every day at 8:00 AM IST';
 q('.hero p').textContent='Keep RoleScout running in the tray to find new matches. You decide where to apply.';
 by('toggle').setAttribute('aria-label','Enable daily search at 8 AM India time');
 by('toggle').setAttribute('role','switch');
 by('query').setAttribute('aria-label','Search listings');
 by('filter').setAttribute('aria-label','Application stage');
 by('bar').setAttribute('aria-label','Confirmed applications today');
 by('scan').prepend(icon(5));
 q('.two h2').textContent='Search status';
 by('preferences').elements.keywords.placeholder='Python, AI, backend';
 by('preferences').elements.location.placeholder='India, Remote';
 q('#preferences h2').textContent='Find opportunities';
 q('#preferences button[type=submit]').textContent='Show matches';
 q('#preferences .actions').append(Object.assign(document.createElement('small'),{textContent:'Use commas to separate alternatives.'}));
 q('.switch-area').before(Object.assign(document.createElement('div'),{className:'flight'}));
 q('.flight').append(icon(6));
 q('.side-bottom').before(by('extension-setup'));
 const stop=by('stop');by('scan').after(stop);
 const nav=[...document.querySelectorAll('nav button')];
 nav.forEach((button,i)=>button.prepend(icon(i)));
 function sync(){
   const away=by('overview').hidden;
   hero.hidden=away;by('stats').hidden=away;
   nav.forEach(b=>b.classList.contains('active')?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
   window.scrollTo(0,0);
 }
 new MutationObserver(sync).observe(by('heading'),{childList:true});
 sync();
 const art=()=>[...by('stats').children].forEach((card,i)=>card.prepend(icon([1,7,4,6][i])));
 new MutationObserver(art).observe(by('stats'),{childList:true});art();
 const tools=by('daily').nextElementSibling;
 const group=by('overview').querySelector('.two');
 by('overview').append(group,tools);
})();

