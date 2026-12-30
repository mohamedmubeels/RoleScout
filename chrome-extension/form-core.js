/* Runs only after a user chooses an approved application tab. */
globalThis.RoleScoutForm={
 inspect(packet,mode='inspect'){
  const normal=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const visible=el=>!!(el.getClientRects().length)&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none';
  const forms=[...document.querySelectorAll('form')].filter(f=>visible(f)&&[...f.querySelectorAll('input,textarea,select')].some(visible));
  const form=forms.length===1?forms[0]:null;
  const cap=!!document.querySelector('iframe[src*="captcha"],iframe[src*="recaptcha"],iframe[src*="hcaptcha"],[data-sitekey],#captcha,[class*="captcha"]');
  const supported=['jobs.lever.co','jobs.ashbyhq.com','job-boards.greenhouse.io','boards.greenhouse.io'].includes(location.hostname);
  const allowed={full:packet.name,email:packet.email,phone:packet.phone,github:packet.github,linkedin:packet.linkedin};
  const names={full:['full name','name','candidate name','fullname'],email:['email','email address','emailaddress','email address required'],phone:['phone','phone number','phonenumber','mobile number','telephone','tel'],github:['github','github url','github profile'],linkedin:['linkedin','linkedin url','linkedin profile']};
  const filled=[],unresolved=[],preview=[],blockers=[];
  if(!form)return {filled,unresolved,preview,blockers:['Expected exactly one visible application form; found '+forms.length],submitReady:false};
  const labels=el=>[el.name,el.id,el.getAttribute('aria-label'),el.getAttribute('autocomplete'),...Array.from(el.labels||[]).map(l=>l.textContent)].map(normal);
  for(const el of [...form.querySelectorAll('input,textarea,select')]){
   if(el.disabled||!visible(el)||['hidden','submit','button','reset','image'].includes(el.type))continue;
   const ls=labels(el),label=ls.filter(Boolean).join(' / ')||el.tagName;
   const key=Object.keys(names).find(k=>ls.some(x=>names[k].includes(x)));
   const isResume=el.type==='file'&&ls.some(x=>/^(resume|resume cv|cv|upload resume|resume file|required resume)$/.test(x));
   if(mode==='fill'&&!el.readOnly&&!el.value&&key&&allowed[key]&&['text','email','tel','url'].includes(el.type)){
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(allowed[key]));el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));filled.push(key)
   }
   if(mode==='fill'&&isResume&&packet.resumeBase64&&!el.files.length){try{const bytes=Uint8Array.from(atob(packet.resumeBase64),c=>c.charCodeAt(0));if(bytes.length>1000000||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('Invalid PDF');const transfer=new DataTransfer();transfer.items.add(new File([bytes],'rolescout-resume.pdf',{type:'application/pdf'}));el.files=transfer.files;el.dispatchEvent(new Event('change',{bubbles:true}));filled.push('resume PDF')}catch(err){blockers.push('Resume attachment: '+err.message)}}
   const value=el.type==='file'?[...el.files].map(x=>x.name).join(', '):['checkbox','radio'].includes(el.type)?(el.checked?'Checked':'Not checked'):el.value;
   const hasValue=el.type==='file'?el.files.length>0:['checkbox','radio'].includes(el.type)?el.checked:!!el.value.trim();
   if(el.required&&(!hasValue||!el.checkValidity()))unresolved.push(label);
   if(['checkbox','radio'].includes(el.type)&&/consent|agree|terms|privacy|certify|declaration|authorize|acknowledge/i.test(label))blockers.push('Manual declaration: '+label);
   preview.push({label,value:String(value).slice(0,200)});
  }
  if(cap)blockers.push('CAPTCHA / bot challenge detected');
  if(!supported)blockers.push('Automatic submission limited to supported ATS domains');
  const submits=[...form.querySelectorAll('button,input[type="submit"]')].filter(el=>visible(el)&&!el.disabled&&/^(submit application|submit|apply now|send application)$/i.test(String(el.textContent||el.value||'').trim())&&(el.type==='submit'||el.tagName==='BUTTON'));
  if(submits.length!==1)blockers.push('Could not identify exactly one final submit button');
  const submitReady=unresolved.length===0&&blockers.length===0&&form.checkValidity();
  // Submission is permitted only from a distinct user-confirmed action after review, never from fill or inspect.
  if(mode==='submit'&&JSON.stringify(preview)!==JSON.stringify(packet.expectedPreview)){blockers.push('Form changed since review; inspect again');return {filled,unresolved,preview,blockers,submitReady:false,submissionInitiated:false}} if(mode==='submit'&&submitReady)submits[0].click();
  return {filled,unresolved,preview,blockers,submitReady,submissionInitiated:mode==='submit'&&submitReady};
 }
};

