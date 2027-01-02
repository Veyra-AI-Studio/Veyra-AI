import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const folder=mkdtempSync(resolve('scripts/.studio-check-'));
try{
  const file=join(folder,'studio.mjs');
  await build({entryPoints:['app/studio-suite.tsx'],bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',outfile:file});
  const {StudioSuite,isStudioRequest,studioMode}=await import(pathToFileURL(file));
  for(const [mode,markers] of Object.entries({code:['Choose a coding workflow','Working code','Result','Classic Veyra Code'],connections:['Private chat connection','How do you want to run AI?','On your device','Use an API key','Local AI server','Choose an on-device model','API keys &amp; privacy','Return to chat','Open classic provider catalog','OpenRouter model directory','Load catalog','Browse OpenRouter models'],chat:['What can I help you with?','Free on-device model','Your message','studio-chat-settings','History','Temporary chat','Prompt ideas','Enter to send'],characters:['Character gallery','Send message','Model settings'],writing:['Writing workflow','Working material','Generated text'],compare:['Compare responses','Model A','Model B'],design:['Design canvas','Export PNG','Motion clip'],photo:['Photo editor','Upload','Export edited PNG'],images:['AI image inference','API key','Save generated PNG'],creative:['Character gallery'],media:['Design canvas','Motion clip']})){
    globalThis.location={search:'?studio='+mode};assert.equal(isStudioRequest(),true);
    const markup=renderToStaticMarkup(createElement(StudioSuite,{portable:true}));
    for(const marker of markers)assert.ok(markup.toLowerCase().includes(marker.toLowerCase()),mode+' missing '+marker);
    assert.match(markup,/Saved in browser/);assert.match(markup,/aria-label="Studio tools"/);assert.match(markup,/aria-label="Mobile Studio tools"/);assert.match(markup,/aria-current="page"/);assert.match(markup,/More Veyra tools/);assert.match(markup,/href="\/\?studio=chat"/);assert.doesNotMatch(markup,/api[_-]?key=[^&" ]+/i);
  }
  assert.equal(studioMode('code').id,'code');assert.equal(studioMode('creative').id,'characters');assert.equal(studioMode('media').id,'design');assert.equal(studioMode('unknown').id,'chat');
  const css=readFileSync('app/studio-suite.css','utf8');assert.match(css,/grid-template-columns:230px minmax\(0,1fr\)/);assert.match(css,/@media\(max-width:780px\)/);assert.match(css,/@media\(max-width:460px\)/);
  for(const search of ['', '?utm_source=home', '?studio=chat']){
    globalThis.location={search};assert.equal(isStudioRequest(),true,search);
    assert.match(renderToStaticMarkup(createElement(StudioSuite,{portable:true})),/What can I help you with/);
  }
  for(const search of ['?page=home','?page=download','?page=status','?page=privacy','?workspace=chat','?workspace=code','?workspace=providers&provider=2','?plans=compare','?plans=stripe']){
    globalThis.location={search};assert.equal(isStudioRequest(),false,search);
  }
  globalThis.location={search:''};
  const portableMarkup=renderToStaticMarkup(createElement(StudioSuite,{portable:true}));
  const hostedMarkup=renderToStaticMarkup(createElement(StudioSuite,{portable:false}));
  for(const markup of [portableMarkup,hostedMarkup])assert.match(markup,/href="\/\?workspace=chat" aria-label="Open classic chat"/);
  assert.match(hostedMarkup,/href="\/\?page=home"/);
  assert.match(hostedMarkup,/href="\/account"/);
  assert.doesNotMatch(portableMarkup,/href="\/account"/);
  assert.match(readFileSync('app/client.tsx','utf8'),/isStudioRequest\(\).*StudioSuite/);
  assert.match(readFileSync('app/portable.tsx','utf8'),/StudioSuite portable/);assert.match(readFileSync('app/portable.tsx','utf8'),/LocalProfileAccount/);
  const classicFile=join(folder,'classic.mjs');
  await build({entryPoints:['app/classic-navigation.tsx'],bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',outfile:classicFile});
  const {ClassicWorkspaceNav,ClassicWorkspaceHeader}=await import(pathToFileURL(classicFile));
  const nav=renderToStaticMarkup(createElement(ClassicWorkspaceNav,{portable:false,coding:false,paid:false,brandName:'Veyra',savedCount:0}));
  assert.match(nav,/<details class="classicNavGroup">/);
  for(const label of ['Veyra Studio','Models &amp; providers','Veyra Code','Prompt library','Plugins','Trading'])assert.ok(nav.includes(label),label);
  const closed=renderToStaticMarkup(createElement(ClassicWorkspaceHeader,{portable:true,coding:false,temporary:false,optionsOpen:false}));
  assert.match(closed,/Workspace options/);assert.doesNotMatch(closed,/Temporary chat|Cerberus Music|Sign in to Veyra Cloud|Provider status/);
  const opened=renderToStaticMarkup(createElement(ClassicWorkspaceHeader,{portable:true,coding:false,temporary:true,optionsOpen:true}));
  for(const label of ['Temporary chat','Cerberus Music','Sign in to Veyra Cloud','Service status','Models &amp; providers'])assert.ok(opened.includes(label),label);
  assert.match(opened,/classicTempBadge/);assert.match(opened,/Sign in to Local/);assert.match(opened,/aria-pressed="true"/);
  const classic=readFileSync('app/assistant.tsx','utf8');
  assert.match(classic,/ClassicWorkspaceNav/);assert.match(classic,/ClassicWorkspaceHeader/);
  assert.doesNotMatch(classic,/<Banner \/>|className="stars"|quickWorkspaces/);
  assert.equal((classic.match(/className="tone composerModel"/g)||[]).length,1);
  assert.match(readFileSync('app/wall.tsx','utf8'),/name: 'Minimal'/);
  console.log('Studio guest routes, all nine tools, aliases, grouped navigation, responsive rules and portable entry markup passed.');
}finally{rmSync(folder,{recursive:true,force:true})}
