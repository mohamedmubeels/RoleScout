import {inflateSync,inflateRawSync} from 'node:zlib';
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
function pdf(b){
 if(!b.toString('latin1',0,5).startsWith('%PDF-'))throw Error('Invalid PDF');
 const result=spawnSync('pdftotext',['-enc','UTF-8','-','-'],{input:b,timeout:5000,maxBuffer:limit,windowsHide:true});
 if(result.status===0&&result.stdout.length)return result.stdout.toString();
 let text='',budget=limit;
 for(const m of b.toString('latin1').matchAll(/\bstream\r?\n([\s\S]*?)endstream/g)){
 let data=Buffer.from(m[1],'latin1');
 if(data[0]===120){try{data=inflateSync(data,{maxOutputLength:budget})}catch{continue}}
 budget-=data.length;if(budget<=0)break;
 for(const line of data.toString('latin1').matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g))text+=line[1].replace(/\\([\\()])/g,'$1')+'\n'
 }return text}
export function parseResume(name,b){
 if(!b.length||b.length>limit)throw Error('Choose a file up to 4 MB');
 let ext=name.toLowerCase().split('.').pop();
 const raw=ext==='pdf'?pdf(b):ext==='docx'?word(b):ext==='txt'?b.toString('utf8'):'';
 const text=raw.replace(/\r/g,'').replace(/\n\s*\n/g,'\n').trim().slice(0,30000);
 if(text.length<15||text.includes('\0'))throw Error('No readable text. Try DOCX, TXT or paste your details.');
 const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
 const skills=lines.findIndex(l=>/^(technical )?skills\b/i.test(l));
 return {name:lines[0].split('|')[0].trim().slice(0,90),email:text.match(/[\w.+-]+@[\w.-]+\.\w+/)?.[0]||'',skills:skills<0?'':lines[skills].replace(/^(technical )?skills\s*:?\s*/i,'')||lines[skills+1]||'',github:text.match(/https:\/\/github\.com\/[\w-]+/i)?.[0]||'',linkedin:text.match(/https:\/\/(?:www\.)?linkedin\.com\/in\/[\w-]+/i)?.[0]||'',projects:lines.slice(1).filter(x=>!x.includes('@')).join('\n').slice(0,12000)}
}
