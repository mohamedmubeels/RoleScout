// Portable build from an explicit allowlist. Never archive the working directory.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url));
process.chdir(root);
if(process.platform!=='win32'||process.arch!=='x64'||Number(process.versions.node.split('.')[0])<22)
 throw Error('Use Node.js 22+ x64 on Windows');
const files=[
 'RoleScout.exe','README.md','ARCHITECTURE.md','PERFORMANCE.md','Setup_Chrome_Helper.cmd',
 'server.mjs','tracker.mjs','agents.mjs','daily.mjs','filters.mjs','resume-import.mjs',
 'resume-pdf.mjs','source-registry.mjs','local-ai.mjs','desktop.js','package.json',
 'public/app.js','public/style.css','public/index.html',
 ...['manifest.json','popup.js','popup.css','popup.html','form-core.js','batch.js','batch.html'].map(f=>'chrome-extension/'+f)
];
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rolescout-pack-'));
const stage=path.join(temp,'RoleScout');
const zip=path.join(root,'dist','RoleScout-Windows-x64.zip');
const run=(program,args,opts={})=>execFileSync(program,args,{stdio:'inherit',windowsHide:true,...opts});
try{
 run('cmd.exe',['/d','/c','Build_Windows.cmd']);
 for(const file of files){
  const dest=path.join(stage,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.copyFileSync(file,dest);
 }
 fs.mkdirSync(path.join(stage,'runtime'));
 fs.copyFileSync(process.execPath,path.join(stage,'runtime','node.exe'));
 const response=await fetch('https://raw.githubusercontent.com/nodejs/node/'+process.version+'/LICENSE',{signal:AbortSignal.timeout(30000)});
 const license=await response.text();
 if(!response.ok||!license.startsWith('Node.js is licensed')||license.length<50000)throw Error('Cannot verify Node license bundle');
 fs.writeFileSync(path.join(stage,'runtime','LICENSE'),license);
 run(path.join(stage,'RoleScout.exe'),['--self-test'],{cwd:stage,timeout:45000});
 fs.mkdirSync(path.dirname(zip),{recursive:true});
 run('tar.exe',['-a','-cf',zip,'-C',temp,'RoleScout']);
 const digest=createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
 console.log(zip,fs.statSync(zip).size,'bytes',digest);
}finally{
 // Only the files created by this build in a fresh staging folder.
 for(const f of files.concat(['runtime/node.exe','runtime/LICENSE'])){
  const target=path.join(stage,f);
  if(fs.existsSync(target))fs.unlinkSync(target);
 }
 for(const folder of ['runtime','public','chrome-extension','']){
  const target=path.join(stage,folder);
  if(fs.existsSync(target))fs.rmdirSync(target);
 }
 fs.rmdirSync(temp);
}
