import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {windowsResource} from './windows-resource.mjs';
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version, r=windowsResource(version);
assert.equal(r.readUInt16LE(0),0x8664);
assert.equal(r.readUInt16LE(2),1);
assert.equal(r.subarray(20,25).toString(),'.rsrc');
for(const s of ['ProductName','Veyra Local','ProductVersion','FileVersion',version,'Veyra-Local-'+version+'-windows-x64.exe']) {
 assert.ok(r.includes(Buffer.from(s+'\0','utf16le')),s);
}
assert.deepEqual(windowsResource(version),r);
assert.throws(()=>windowsResource('99999.0.0'),/fit uint16/);
console.log('Windows resource is deterministic and includes the exact product and version metadata.');
