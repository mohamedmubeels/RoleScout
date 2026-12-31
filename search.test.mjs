import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,fits,defaults,cleanFilters} from './filters.mjs';
import {parseResume} from './resume-import.mjs';
import {resumePdf} from './resume-pdf.mjs';
const cases=[
 {title:'Research Intern',employment:'FullTime',description:'Unpaid internship',location:'Delhi'},
 {title:'Accountant',employment:'FullTime',description:'Annual salary INR 500000',location:'Mumbai'},
 {title:'Design Intern',description:'Paid internship',location:'Remote'},
 {title:'Editor',employment:'Part-time'},
 {title:'Writer',employment:'Contract'}
];
for(const [kind,pay,indices] of [['All','All',[0,1,2,3,4]],['Internship','All',[0,2]],['Full-time','Paid',[1]],['Research internship','Unpaid',[0]],['Part-time','Unknown',[3]],['Contract','All',[4]],['All','Paid',[1,2]],['Internship','Unpaid',[0]]]){
 test(kind+' / '+pay,()=>assert.deepEqual(cases.flatMap((x,i)=>fits(x,{...defaults,kind,pay})?[i]:[]),indices))}
test('keywords, location and validation',()=>{assert.ok(fits(cases[1],{...defaults,location:'Mumbai, Delhi',keywords:'design, account'}));assert.throws(()=>cleanFilters({kind:'allwrong'}));assert.equal(classify({title:'AI intern',description:'No stipend'}).compensation,'Unpaid')});
const text='Ada Sample\nada@example.invalid\nSkills: Python, SQL\nBuilt data tools';
test('TXT extraction',()=>assert.equal(parseResume('sample.txt',Buffer.from(text)).skills,'Python, SQL'));
test('PDF extraction',()=>assert.equal(parseResume('sample.pdf',resumePdf({name:'Ada Sample',email:'ada@example.invalid',summary:'Test',skills:'Python',projects:['Example']})).email,'ada@example.invalid'));
test('DOCX extraction',()=>{
const xml=Buffer.from('<w:document><w:p>Ada Sample</w:p><w:p>ada@example.invalid</w:p></w:document>'),key=Buffer.from('word/document.xml');
const local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
local.writeUInt32LE(0x04034b50);local.writeUInt16LE(key.length,26);central.writeUInt32LE(0x02014b50);central.writeUInt32LE(xml.length,20);central.writeUInt16LE(key.length,28);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,10);end.writeUInt32LE(30+key.length+xml.length,16);
assert.equal(parseResume('sample.docx',Buffer.concat([local,key,xml,central,key,end])).email,'ada@example.invalid')});
test('malformed resumes fail clearly',()=>{for(const ext of ['pdf','docx','txt'])assert.throws(()=>parseResume('a.'+ext,Buffer.from('bad')))});

test('resume import detects PDF data without relying on the extension',()=>assert.equal(parseResume('download',resumePdf({name:'Ada Sample',email:'ada@example.invalid',summary:'Test',skills:'Python',projects:['Example']})).email,'ada@example.invalid'));
test('resume import rejects oversized input',()=>assert.throws(()=>parseResume('a.pdf',Buffer.alloc(4194305)),/4 MB/));
