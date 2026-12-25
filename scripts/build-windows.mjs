// Build a standalone unsigned Windows x64 launcher from a reviewed Veyra Local www tree.
// Run after npm run package:local. Requires Go's standard-library compiler (1.23+).
import { windowsResource } from './windows-resource.mjs';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, statSync, readdirSync, rmSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
const [, , wwwArg='dist/Veyra-Local/www', outArg='dist/Veyra-Local-windows-x64.exe'] = process.argv;
const www=resolve(wwwArg), output=resolve(outArg), go=process.env.GO_BINARY||'go';
const version=JSON.parse(readFileSync('package.json','utf8')).version;
if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(version)) throw Error('Invalid release version');
const release=JSON.parse(readFileSync(join(www,'release.json'),'utf8'));
const config=JSON.parse(readFileSync(join(www,'api/config.json'),'utf8'));
if(release.version!==version||config.scope!=='local'||config.admin!==false||config.cloud!==false||('username' in config)) throw Error('Invalid local release metadata');
const files=['index.html','client.js','client.css','favicon.svg','release.json','api/config.json','api/billing.json','dusk.png','orb.png','veyra-ai.png','veyra-echo.png','inter.woff2','manrope.woff2','LICENSE-inter.txt','LICENSE-manrope.txt','client.js.LEGAL.txt','auth.css','billing.html','legal.html','echo.html','echo-terms.html','echo-privacy.html','echo.webp','engine/cache.js','engine/local.js','engine/veyra.js','engine/LICENSE-onnxruntime.txt','engine/LICENSE-transformers.txt','engine/README.md'];
const required=new Set(['index.html','client.js','client.css','release.json','api/config.json','api/billing.json','engine/cache.js','engine/local.js','engine/veyra.js']);
const engine=join(www,'engine');
for(const f of readdirSync(engine)) if(/^(transformers\.min\.js|ort-wasm[a-z0-9._-]+\.(mjs|wasm))$/.test(f))files.push('engine/'+f);
const stage=mkdtempSync(join(tmpdir(),'veyra-windows-'));
try {
 const root=realpathSync(www);
 mkdirSync(join(stage,'www'));
 for(const name of files){
  const src=join(www,name), dest=join(stage,'www',name);
  let stat;try{stat=statSync(src)}catch(e){if(required.has(name))throw e;continue}
  if(realpathSync(src)!==join(root,name)||!stat.isFile()||stat.size>100*1024*1024)throw Error('Unsafe or oversized public asset: '+name);
  mkdirSync(dirname(dest),{recursive:true});copyFileSync(src,dest);
 }
 copyFileSync('LICENSE',join(stage,'www','LICENSE-VEYRA.txt'));
 const goroot=spawnSync(go,['env','GOROOT'],{encoding:'utf8',env:{...process.env,GOTOOLCHAIN:'local'}});
 if(goroot.status!==0||!goroot.stdout.trim()) throw Error('Unable to locate Go compiler license');
 copyFileSync(join(goroot.stdout.trim(),'LICENSE'),join(stage,'www','LICENSE-GO.txt'));
 copyFileSync(join(goroot.stdout.trim(),'PATENTS'),join(stage,'www','PATENTS-GO.txt'));
 copyFileSync('local/windows/main.go',join(stage,'main.go'));
 mkdirSync(dirname(output),{recursive:true});
 const target=process.env.VEYRA_LAUNCHER_TEST_NATIVE==='1'?process.platform==='linux'?'linux':'darwin':'windows';
 if(target==='windows'){
  // Optional icon from the existing Veyra brand. Metadata never depends on this tool.
  const iconOut=join(stage,'icon.png');
  const iconArgs=[join(stage,'www','veyra-ai.png'),'-resize','256x256!','-strip','-define','png:exclude-chunks=date,time','PNG32:'+iconOut];
  let iconBuild=spawnSync('magick',iconArgs,{stdio:'ignore'});
  if(iconBuild.status!==0) iconBuild=spawnSync('convert',iconArgs,{stdio:'ignore'});
  const icon=iconBuild.status===0?readFileSync(iconOut):null;
  if(!icon)console.warn('No ImageMagick icon conversion; embedding version metadata without an icon.');
  writeFileSync(join(stage,'version.syso'),windowsResource(version,icon));
 }
 const build=spawnSync(go,['build','-trimpath','-buildvcs=false','-ldflags','-s -w -X main.version='+version,'-o',output,'.'],{cwd:stage,stdio:'inherit',env:{...process.env,GOOS:target,GOARCH:'amd64',CGO_ENABLED:'0',GOTOOLCHAIN:'local',GO111MODULE:'off',GOPROXY:'off',GOSUMDB:'off',GOCACHE:process.env.GOCACHE||join(tmpdir(),'veyra-go-build-cache')}});
 if(build.status!==0) throw Error('Go build failed');
 writeFileSync(output+'.sha256',createHash('sha256').update(readFileSync(output)).digest('hex')+'  '+output.split(/[\\/]/).at(-1)+'\n');
 console.log('Built unsigned '+output+' (SHA-256: '+output+'.sha256)');
} finally {rmSync(stage,{recursive:true,force:true})}
