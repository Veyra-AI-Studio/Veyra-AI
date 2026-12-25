// Minimal deterministic AMD64 COFF resource object for the Go internal PE linker.
// No external resource tool; VERSIONINFO follows the documented Win32 structures.
// https://learn.microsoft.com/windows/win32/menurc/version-information
const u16=(...v)=>{const b=Buffer.alloc(v.length*2);v.forEach((x,i)=>b.writeUInt16LE(x,i*2));return b}
const u32=(...v)=>{const b=Buffer.alloc(v.length*4);v.forEach((x,i)=>b.writeUInt32LE(x>>>0,i*4));return b}
const str=s=>Buffer.from(s+'\0','utf16le');
const align=b=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);
const join=(...bits)=>Buffer.concat(bits);
function versionBlock(name,value,kind,children=[]){
 const valLen=kind===1?value.length/2:value.length;
 const header=align(join(u16(0,valLen,kind),str(name)));
 const out=join(header,align(value),...children.map(align));
 out.writeUInt16LE(out.length,0);return out;
}
function versionInfo(version){
 const [main,beta]=version.split('-beta.');
 const nums=[...main.split('.').map(Number),Number(beta||0)];
 if(nums.length!==4||nums.some(n=>!Number.isInteger(n)||n<0||n>65535))throw Error('PE version fields must fit uint16');
 const ms=(nums[0]<<16)|nums[1],ls=(nums[2]<<16)|nums[3];
 const fixed=u32(0xfeef04bd,0x10000,ms,ls,ms,ls,0x3f,beta?2:0,0x40004,1,0,0,0);
 const strings={ProductName:'Veyra Local',FileDescription:'Veyra Local standalone launcher',FileVersion:version,ProductVersion:version,InternalName:'VeyraLocal',OriginalFilename:'Veyra-Local-'+version+'-windows-x64.exe',LegalCopyright:'Veyra AI Studio contributors'};
 const table=versionBlock('040904B0',Buffer.alloc(0),1,Object.entries(strings).map(([key,value])=>versionBlock(key,str(value),1)));
 const sfi=versionBlock('StringFileInfo',Buffer.alloc(0),1,[table]);
 const trans=versionBlock('Translation',u16(0x409,1200),0);
 const vfi=versionBlock('VarFileInfo',Buffer.alloc(0),1,[trans]);
 return versionBlock('VS_VERSION_INFO',fixed,0,[sfi,vfi]);
}
export function windowsResource(version,icon=null){
 // Numeric type -> resource ID -> en-US language leaf. Icon is PNG-encoded 256px.
 const records=[{type:16,id:1,bytes:versionInfo(version)}];
 if(icon){
  if(!icon.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||icon.readUInt32BE(16)!==256||icon.readUInt32BE(20)!==256)throw Error('Expected 256×256 PNG icon');
  const group=join(u16(0,1,1),Buffer.from([0,0,0,0]),u16(1,32),u32(icon.length),u16(1));
  records.push({type:3,id:1,bytes:icon},{type:14,id:1,bytes:group});
 }
 records.sort((a,b)=>a.type-b.type);
 const n=records.length;let dirEnd=16+8*n+48*n;
 const entryStart=dirEnd;let dataOffset=entryStart+n*16;
 const table=Buffer.alloc(dataOffset);
 function directory(at,ids){
  table.writeUInt16LE(ids.length,at+14);
  ids.forEach(([id,target],i)=>{table.writeUInt32LE(id,at+16+i*8);table.writeUInt32LE(target>>>0,at+20+i*8)})
 }
 const relocations=[];
 directory(0,records.map((r,i)=>[r.type,0x80000000|(16+8*n+48*i)]));
 const payload=[];
 records.forEach((r,i)=>{
  const typeDir=16+8*n+48*i, langDir=typeDir+24, entry=entryStart+16*i;
  directory(typeDir,[[r.id,0x80000000|langDir]]);
  directory(langDir,[[0x409,entry]]);
  table.writeUInt32LE(dataOffset,entry);table.writeUInt32LE(r.bytes.length,entry+4);
  relocations.push(join(u32(entry,0),u16(3))); // IMAGE_REL_AMD64_ADDR32NB to .rsrc
  const a=align(r.bytes);payload.push(a);dataOffset+=a.length;
 });
 const section=join(table,...payload);
 const reloc=join(...relocations);
 const rawPtr=60,relocPtr=rawPtr+section.length,symPtr=relocPtr+reloc.length;
 const coff=join(u16(0x8664,1),u32(0,symPtr,1),u16(0,0));
 const sectionHeader=Buffer.alloc(40);sectionHeader.write('.rsrc',0,'ascii');sectionHeader.writeUInt32LE(section.length,16);
 sectionHeader.writeUInt32LE(rawPtr,20);sectionHeader.writeUInt32LE(relocPtr,24);sectionHeader.writeUInt16LE(n,32);
 sectionHeader.writeUInt32LE(0x40000040,36); // initialized read-only data
 const sym=Buffer.alloc(18);sym.write('.rsrc',0,'ascii');sym.writeInt16LE(1,12);sym[16]=3; // static section symbol
 return join(coff,sectionHeader,section,reloc,sym,u32(4));
}
