// A multi-resolution Windows icon drawn without external image dependencies.
import fs from 'node:fs';
const sizes=[16,24,32,48,64,128];
const header=Buffer.alloc(6+16*sizes.length);
header.writeUInt16LE(1,2); header.writeUInt16LE(sizes.length,4);
let offset=header.length;
const frames=sizes.map((n,i)=>{
 const mask=Math.ceil(n/32)*4;
 const frame=Buffer.alloc(40+n*n*4+mask*n);
 [40,n,2*n,0x200001,0,4*n*n].forEach((v,j)=>frame.writeUInt32LE(v,j*4));
 const d=6+16*i;
 header[d]=header[d+1]=n;
 header.writeUInt16LE(1,d+4);header.writeUInt16LE(32,d+6);
 header.writeUInt32LE(frame.length,d+8);header.writeUInt32LE(offset,d+12);offset+=frame.length;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   let a=0,r=0,g=0,b=0;
   for(let u=0;u<4;u++)for(let v=0;v<4;v++){
    const X=(x+(u+.5)/4)/n-.5,Y=(y+(v+.5)/4)/n-.5;
    if(Math.hypot(Math.max(0,Math.abs(X)-.26),Math.max(0,Math.abs(Y)-.26))>.23)continue;
    const ring=Math.abs(Math.hypot(X,Y)-.326)<.027;
    const needle=Math.abs(X-Y)/.51+Math.abs(X+Y)/.18<1;
    const t=Y+.5;
    const rgb=ring?[221,247,255]:needle?(X>Y?[255,255,255]:[104,244,218]):[78-38*t,154-85*t,255-30*t];
    a++;r+=rgb[0];g+=rgb[1];b+=rgb[2];
   }
   const p=40+4*((n-y-1)*n+x);
   if(a)frame.set([b/a,g/a,r/a,Math.round(255*a/16)],p);
   else frame[40+4*n*n+(n-y-1)*mask+(x>>3)]|=128>>(x%8);
 }
 return frame;
});
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/RoleScout.ico',Buffer.concat([header,...frames]));

import {files} from './payload.mjs';
fs.writeFileSync('dist/files.txt',[...files,'runtime/LICENSE','runtime/node.exe'].join('\n'));
