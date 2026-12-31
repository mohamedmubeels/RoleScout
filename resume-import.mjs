import {fileURLToPath} from 'node:url';
import {inflateRawSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
const limit=4*1024*1024;
function word(b){
 const end=b.lastIndexOf(Buffer.from([80,75,5,6]));
 if(end<0)throw Error('Invalid Word file');
 let i=b.readUInt32LE(end+16);
 for(let n=0;n<b.readUInt16LE(end+10);n++){
 const len=b.readUInt16LE(i+28);
 if(b.toString('utf8',i+46,i+46+len)==='word/document.xml'){
 const p=b.readUInt32LE(i+42),start=p+30+b.readUInt16LE(p+26)+b.readUInt16LE(p+28);
 let data=b.subarray(start,start+b.readUInt32LE(i+20));
 if(b.readUInt16LE(i+10)===8)data=inflateRawSync(data,{maxOutputLength:limit});
 return data.toString().replaceAll('</w:p>','\n').replace(/<[^>]+>/g,'').replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>')}
 i+=46+len+b.readUInt16LE(i+30)+b.readUInt16LE(i+32)}
 throw Error('Missing Word document')}
// Keep PDF parsing out of the local service process. Never send files off-device.
if(process.argv[1]===fileURLToPath(import.meta.url)&&process.argv[2]==='--read-pdf'){
 try{
  const {getDocument}=await import('./docs/pdf.min.mjs');
  const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
  const pdf=await getDocument({data:new Uint8Array(Buffer.concat(chunks)),verbosity:0,isEvalSupported:false}).promise;
  let text='';try{for(let i=1;i<=Math.min(pdf.numPages,10);i++){
   const page=await pdf.getPage(i);for(const item of (await page.getTextContent()).items)text+=(item.str||'')+(item.hasEOL?'\n':'');text+='\n';
   if(text.length>30000)break;
  }}finally{await pdf.destroy()}
  process.stdout.write('\nRS_RESULT:'+JSON.stringify(text.slice(0,30000)));
 }catch(e){process.exitCode=e.name==='PasswordException'?3:2}
}
function pdf(b){
 if(!b.subarray(0,1024).includes('%PDF-'))throw Error('Invalid PDF. Export it again as a PDF or TXT.');
 const r=spawnSync(process.execPath,['--max-old-space-size=256',fileURLToPath(import.meta.url),'--read-pdf'],{input:b,encoding:'utf8',timeout:18000,maxBuffer:limit,windowsHide:true});
 if(r.status===3)throw Error('This PDF needs a password. Choose an unlocked copy.');
 if(r.status!==0||!r.stdout.includes('\nRS_RESULT:'))throw Error('PDF could not be opened. Try exporting a new PDF, DOCX or TXT.');
 const text=JSON.parse(r.stdout.split('\nRS_RESULT:').at(-1));if(!text.trim())throw Error('No text layer found. Use OCR or upload DOCX or TXT.');return text;
}
export function parseResume(name,b){
 if(!b.length||b.length>limit)throw Error('Choose a file up to 4 MB');
 let ext=name.toLowerCase().split('.').pop();
 if(b.subarray(0,1024).includes('%PDF-'))ext='pdf';else if(b[0]===80&&b[1]===75)ext='docx';
 const raw=ext==='pdf'?pdf(b):ext==='docx'?word(b):ext==='txt'?b.toString('utf8'):'';
 const text=raw.replace(/\r/g,'').replace(/\n\s*\n/g,'\n').trim().slice(0,30000);
 if(text.length<15||text.includes('\0'))throw Error('No readable text. Try DOCX, TXT or paste your details.');
 const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
 const skills=lines.findIndex(l=>/^(technical )?skills\b/i.test(l));
 return {phone:text.match(/(?:\+91[ -]?)?\b[6-9](?:[ -]?\d){9}\b/)?.[0]||'',college:lines.find(l=>/\b(?:institute|college|university)\b/i.test(l))?.split('|')[0].trim()||'',graduation:text.match(/(?:graduation|expected|class of)[^\n]{0,40}?\b(20\d\d)\b/i)?.[1]||'',name:lines[0].split('|')[0].trim().slice(0,90),email:text.match(/[\w.+-]+@[\w.-]+\.\w+/)?.[0]||'',skills:skills<0?'':lines[skills].replace(/^(technical )?skills\s*:?\s*/i,'')||lines[skills+1]?.replace(/^languages\s*:\s*/i,'')||'',github:text.match(/https:\/\/github\.com\/[\w-]+/i)?.[0]||'',linkedin:text.match(/https:\/\/(?:www\.)?linkedin\.com\/in\/[\w-]+/i)?.[0]||'',projects:lines.slice(1).filter(x=>!x.includes('@')).join('\n').slice(0,12000)}
}
