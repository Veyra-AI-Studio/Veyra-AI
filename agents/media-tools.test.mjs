import test from 'node:test';
import assert from 'node:assert/strict';
import { cropPlan, validatePhoto, photoFilter, photoDefaults, seededRandom, posterSeed, generateImage, IMAGE_API, IMAGE_MODEL } from '../app/media-tools.mjs';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfQAAAABJRU5ErkJggg==';

test('local editor accepts only bounded raster images',()=>{
  assert.doesNotThrow(()=>validatePhoto({type:'image/jpeg',size:1024}));
  assert.throws(()=>validatePhoto({type:'image/svg+xml',size:1024}));
  assert.throws(()=>validatePhoto({type:'image/png',size:21*1024*1024}));
  assert.throws(()=>cropPlan(9000,9000,'square'),/dimensions/);
});

test('centered square and rotated landscape crops preserve the chosen ratio',()=>{
  const square=cropPlan(3200,2000,'square');
  assert.equal(square.sx,600);
  assert.equal(square.sy,0);
  assert.equal(square.width,2000);
  assert.equal(square.height,2000);
  const rotated=cropPlan(3000,3000,'wide',100,90);
  assert.equal(rotated.width,2048);
  assert.equal(rotated.height,1152);
  assert.equal(rotated.dw,1152);
  assert.equal(rotated.dh,2048);
  const zoomed=cropPlan(1600,800,'original',200,0);
  assert.equal(zoomed.width,800);
  assert.equal(zoomed.height,400);
  assert.equal(zoomed.sx,400);
});

test('filters are bounded numbers, not untrusted CSS strings',()=>{
  assert.equal(photoFilter(photoDefaults),'brightness(100%) contrast(100%) saturate(100%) grayscale(0%)');
  assert.equal(photoFilter({brightness:0,contrast:999,saturation:'url(https://attacker)',grayscale:120}),'brightness(40%) contrast(160%) saturate(100%) grayscale(100%)');
});

test('poster generator is deterministic, varied and bounded',()=>{
  const a=seededRandom(posterSeed('Veyra title')), b=seededRandom(posterSeed('Veyra title')), c=seededRandom(posterSeed('Other title'));
  const values=Array.from({length:8},a);
  assert.deepEqual(values,Array.from({length:8},b));
  assert.notDeepEqual(values,Array.from({length:8},c));
  assert.ok(values.every(x=>x>=0&&x<1));
});

test('image generation is gated by explicit consent; invalid key/input causes no requests',async()=>{
  let calls=0;const mock=async()=>{calls++;throw Error('Unexpected request');};
  const valid={key:'test-key',prompt:'Landscape sketch',size:'1024x1024'};
  await assert.rejects(generateImage({...valid,confirmed:false},mock),/Confirm/);
  await assert.rejects(generateImage({...valid,key:'test\r\nkey',confirmed:true},mock),/key/);
  await assert.rejects(generateImage({...valid,prompt:'',confirmed:true},mock),/prompt/);
  await assert.rejects(generateImage({...valid,size:'9999x9999',confirmed:true},mock),/size/);
  assert.equal(calls,0);
});

test('consented generation uses fixed official endpoint, one request, no remote image fetch',async()=>{
  const calls=[];
  const result=await generateImage({key:'test-key',prompt:'A watercolor garden',size:'1024x1024',confirmed:true},async(url,options)=>{
    calls.push({url,options});
    return {ok:true,json:async()=>({data:[{b64_json:png,url:'https://unexpected.example/image'}]})};
  });
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,IMAGE_API);
  assert.equal(calls[0].options.credentials,'omit');
  assert.equal(calls[0].options.redirect,'error');
  assert.equal(calls[0].options.headers.Authorization,'Bearer test-key');
  assert.deepEqual(JSON.parse(calls[0].options.body),{model:IMAGE_MODEL,prompt:'A watercolor garden',size:'1024x1024',n:1,quality:'low',output_format:'png'});
  assert.equal(result.type,'image/png');
  assert.ok(result.size>33);
});

test('provider errors and URL-only responses cannot start retries or extra fetches',async()=>{
  let calls=0;
  const input={key:'test-key',prompt:'Landscape',size:'1024x1024',confirmed:true};
  await assert.rejects(generateImage(input,async()=>{calls++;return {ok:false,status:429};}),/429/);
  assert.equal(calls,1);
  await assert.rejects(generateImage(input,async()=>{calls++;return {ok:true,json:async()=>({data:[{url:'https://unexpected.example/image'}]})};}),/PNG/);
  assert.equal(calls,2);
});

import { animationFraction, webmRecorderType, recordVisualClip } from '../app/media-tools.mjs';
class FakeRecorder {
  static isTypeSupported(type){return type==='video/webm;codecs=vp8';}
  state='inactive';
  constructor(stream,opts){this.stream=stream;this.opts=opts;}
  start(){this.state='recording';}
  stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['fake-encoded-frame'])});this.onstop?.();}
}

test('motion loop selects a supported WebM codec and only records silent canvas tracks',async()=>{
  let tracksStopped=0, captureFps=0, phases=[];
  const canvas={captureStream(fps){captureFps=fps;return {getTracks:()=>[{stop(){tracksStopped++;}}],getAudioTracks:()=>[]};}};
  assert.equal(webmRecorderType(FakeRecorder),'video/webm;codecs=vp8');
  assert.equal(animationFraction(1500),.5);
  assert.equal(animationFraction(-100),0);
  assert.equal(animationFraction(4000),1);
  const clip=await recordVisualClip(canvas,p=>phases.push(p),undefined,{duration:250,Recorder:FakeRecorder,raf:fn=>setTimeout(fn,5),caf:clearTimeout});
  assert.equal(captureFps,24);
  assert.equal(clip.type,'video/webm');
  assert.ok(clip.size>0);
  assert.equal(phases[0],0);
  assert.equal(phases.at(-1),1);
  assert.ok(phases.length>2);
  assert.equal(tracksStopped,1);
});

test('motion cancellation stops all tracks without exporting a partial clip',async()=>{
  let tracksStopped=0;
  const canvas={captureStream(){return {getTracks:()=>[{stop(){tracksStopped++;}}],getAudioTracks:()=>[]};}};
  const controller=new AbortController();
  const promise=recordVisualClip(canvas,()=>{},controller.signal,{duration:250,Recorder:FakeRecorder,raf:fn=>setTimeout(fn,5),caf:clearTimeout});
  controller.abort();
  await assert.rejects(promise,/canceled/);
  assert.equal(tracksStopped,1);
});

test('motion recorder rejects an unexpected audio track before encoding',async()=>{
  let tracksStopped=0;
  const canvas={captureStream(){return {getTracks:()=>[{stop(){tracksStopped++;}}],getAudioTracks:()=>[{}]};}};
  await assert.rejects(recordVisualClip(canvas,()=>{},undefined,{Recorder:FakeRecorder,raf:setTimeout,caf:clearTimeout}),/silent/);
  assert.equal(tracksStopped,1);
});
