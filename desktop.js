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
