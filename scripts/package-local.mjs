import {build} from 'esbuild';
import {copyFileSync,cpSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const root='dist/Veyra-Local';
rmSync(root,{recursive:true,force:true});
mkdirSync(root,{recursive:true});
cpSync('local',root,{recursive:true});
copyFileSync('LICENSE',root+'/LICENSE');
const www=root+'/www';
cpSync('public',www,{recursive:true,filter:f=>!f.endsWith('.zip')});
copyFileSync('app/globals.css',www+'/client.css');
await build({bundle:true,jsx:'automatic',minify:true,legalComments:'external',define:{'process.env.NODE_ENV':'"production"'},
stdin:{contents:`
import {createRoot} from 'react-dom/client';
import Assistant from './app/assistant';
import {defaults} from './app/shared';
createRoot(document.getElementById('root')).render(<Assistant initialBrand={defaults} portable/>);`,resolveDir:process.cwd(),loader:'tsx'},outfile:www+'/client.js'});
const data=await build({entryPoints:['app/shared.ts','app/plans.ts'],bundle:true,write:false,outdir:'dist/portable-data',format:'esm'});
const [shared,plans]=await Promise.all(data.outputFiles.map(f=>import('data:text/javascript;base64,'+Buffer.from(f.text).toString('base64'))));
mkdirSync(www+'/api');
writeFileSync(www+'/api/config.json',JSON.stringify({brand:shared.defaults,admin:false,scope:'local',cloud:false}));
writeFileSync(www+'/api/billing.json',JSON.stringify(plans.initial));
rmSync('dist/Veyra-Local.zip',{force:true});
execFileSync('zip',['-q','-r','Veyra-Local.zip','Veyra-Local'],{cwd:'dist'});
