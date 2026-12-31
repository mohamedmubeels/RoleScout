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
import {files} from './payload.mjs';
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
 const local=process.env.ROLESCOUT_NODE_LICENSE;
 const response=local?null:await fetch('https://raw.githubusercontent.com/nodejs/node/'+process.version+'/LICENSE',{signal:AbortSignal.timeout(30000)});
 const license=local?fs.readFileSync(local,"utf8"):await response.text();
 if((response&&!response.ok)||!license.startsWith('Node.js is licensed')||license.length<50000)throw Error('Cannot verify Node license bundle');
 fs.writeFileSync(path.join(stage,'runtime','LICENSE'),license);
 run(path.join(stage,'RoleScout.exe'),['--self-test'],{cwd:stage,timeout:45000});
 fs.mkdirSync(path.dirname(zip),{recursive:true});
 run('tar.exe',['-a','-cf',zip,'-C',temp,'RoleScout']);
 const digest=createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
 console.log(zip,fs.statSync(zip).size,'bytes',digest);
 if(process.argv.includes('--setup')){
  const setup='dist/RoleScout-Setup-x64.exe';
  const compiler=path.join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
  run(compiler,['/nologo','/errorreport:none','/target:winexe','/platform:x64','/optimize+','/main:Setup','/win32icon:dist/RoleScout.ico','/out:'+setup,'/resource:'+zip+',payload','/resource:dist/files.txt,files','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/r:Microsoft.CSharp.dll','Setup.cs','RoleScout.cs']);
  if(!fs.readFileSync(setup).includes(fs.readFileSync(zip)))throw Error('Missing payload');
  if(process.argv.includes('--test-installer'))run(path.resolve(setup),['--self-test'],{timeout:90000});
  else console.log('Verified embedded package only. Windows installation not tested.');
  console.log(setup,fs.statSync(setup).size,createHash('sha256').update(fs.readFileSync(setup)).digest('hex'));
 }
}finally{
 // Only the files created by this build in a fresh staging folder.
 for(const f of files.concat(['runtime/node.exe','runtime/LICENSE'])){
  const target=path.join(stage,f);
  if(fs.existsSync(target))fs.unlinkSync(target);
 }
 for(const folder of ['runtime','public','chrome-extension','docs','']){
  const target=path.join(stage,folder);
  if(fs.existsSync(target))fs.rmdirSync(target);
 }
 fs.rmdirSync(temp);
}
