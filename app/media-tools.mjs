export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
export const MAX_PHOTO_PIXELS = 32_000_000;
export const PHOTO_FORMATS = ['image/png', 'image/jpeg', 'image/webp'];
export const IMAGE_API = 'https://api.openai.com/v1/images/generations';
export const IMAGE_MODEL = 'gpt-image-2.6-flare';
const IMAGE_SIZES = new Set(['1024x1024','1536x1024','1024x1536']);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const photoDefaults = Object.freeze({brightness:100,contrast:100,saturation:100,grayscale:0,rotation:0,format:'original',zoom:100,flip:false});

export function validatePhoto(file) {
  if (!file || !PHOTO_FORMATS.includes(file.type) || !Number.isFinite(file.size) || file.size < 1)
    throw Error('Choose a PNG, JPEG or WebP image.');
  if (file.size > MAX_PHOTO_BYTES) throw Error('Choose an image smaller than 20 MiB.');
}

export function cropPlan(width, height, format, zoom = 100, rotation = 0, maxEdge = 2048) {
  if (![width,height,maxEdge].every(n=>Number.isFinite(n)&&n>0) || width*height > MAX_PHOTO_PIXELS)
    throw Error('Image dimensions are too large. Use an image under 32 megapixels.');
  const ratio = {square:1,portrait:4/5,wide:16/9}[format];
  // A rotated output should match the selected output aspect ratio.
  const sideways = Math.abs(rotation % 180) === 90;
  const cropRatio = ratio && (sideways ? 1/ratio : ratio);
  let sw = width, sh = height;
  if (cropRatio && width/height > cropRatio) sw = height*cropRatio;
  else if (cropRatio) sh = width/cropRatio;
  const enlargement = clamp(Number.isFinite(zoom)?zoom:100,100,200)/100;
  sw /= enlargement; sh /= enlargement;
  const scale = Math.min(1,maxEdge / Math.max(sw,sh));
  const dw = Math.max(1, Math.round(sw*scale)), dh = Math.max(1,Math.round(sh*scale));
  return {sx:(width-sw)/2,sy:(height-sh)/2,sw,sh,dw,dh,width:sideways?dh:dw,height:sideways?dw:dh};
}

export function photoFilter(settings) {
  const n=(name,min,max)=>clamp(Number.isFinite(settings[name])?settings[name]:photoDefaults[name],min,max);
  return 'brightness('+n('brightness',40,160)+'%) contrast('+n('contrast',40,160)+'%) saturate('+n('saturation',0,200)+'%) grayscale('+n('grayscale',0,100)+'%)';
}

export function posterSeed(text) {
  let h=2166136261;
  for (const ch of String(text)) {h=Math.imul(h^ch.codePointAt(0),16777619);}
  return h>>>0;
}

export function seededRandom(seed) {
  let n=seed>>>0;
  return ()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^(n>>>15),1|n);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
}

export async function generateImage({key,prompt,size,confirmed,signal}, fetcher = fetch) {
  // One explicit, fixed-provider request. No retries, automatic fallback, URL fetching, or saved key.
  if (confirmed !== true) throw Error('Confirm this single provider request first.');
  if (typeof key !== 'string' || key.length > 4096 || !key.trim() || /[\r\n]/.test(key)) throw Error('Enter a valid API key.');
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length>4000) throw Error('Enter an image prompt of 1–4,000 characters.');
  if (!IMAGE_SIZES.has(size)) throw Error('Choose a supported size.');
  const r=await fetcher(IMAGE_API,{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    headers:{Authorization:'Bearer '+key.trim(),'Content-Type':'application/json'},
    body:JSON.stringify({model:IMAGE_MODEL,prompt:prompt.trim(),size,n:1,quality:'low',output_format:'png'}),
    signal:signal?AbortSignal.any([signal,AbortSignal.timeout(180000)]):AbortSignal.timeout(180000)});
  if(!r.ok) throw Error('Image provider returned '+r.status+'. Check account access, billing or quota. Requests may incur costs.');
  const data=await r.json();
  const raw=data?.data?.[0]?.b64_json;
  if(typeof raw!=='string' || raw.length>29_000_000 || !/^iVBORw0KGgo[A-Za-z0-9+/=\r\n]*$/.test(raw))
    throw Error('The provider did not return a supported PNG.');
  let bytes;
  try { bytes=Uint8Array.from(atob(raw), c=>c.charCodeAt(0)); }
  catch { throw Error('The provider returned invalid image data.'); }
  if (bytes.length<33 || bytes.length>MAX_PHOTO_BYTES) throw Error('The returned image is too large or incomplete.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const width=view.getUint32(16),height=view.getUint32(20);
  if(!width || !height || width*height>MAX_PHOTO_PIXELS) throw Error('Provider image dimensions are unsupported.');
  return new Blob([bytes],{type:'image/png'});
}

export function animationFraction(elapsedMs, durationMs=3000) {
  return clamp((Number.isFinite(elapsedMs)?elapsedMs:0) / Math.max(1,durationMs),0,1);
}
export function webmRecorderType(Recorder=globalThis.MediaRecorder) {
  if (!Recorder || typeof Recorder.isTypeSupported!=='function') return '';
  return ['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(type=>Recorder.isTypeSupported(type))||'';
}

export function recordVisualClip(canvas,render,signal,{duration=3000,fps=24,Recorder=globalThis.MediaRecorder,raf=globalThis.requestAnimationFrame,caf=globalThis.cancelAnimationFrame,now=()=>performance.now()}={}) {
  if(signal?.aborted)return Promise.reject(Error('Recording canceled.'));
  const mimeType=webmRecorderType(Recorder);
  if (!mimeType || !canvas || typeof canvas.captureStream!=='function' || typeof raf!=='function' || typeof caf!=='function')
    return Promise.reject(Error('This browser cannot record WebM canvas animations.'));
  // Fixed visual-only stream: never ask for microphone, desktop or system audio.
  const elapsed=Math.min(5000,Math.max(250,Number.isFinite(duration)?duration:3000));
  return new Promise((resolve,reject)=>{
    let stream,recorder,frame,timer,deadline,settled=false,started=0;const chunks=[];
    function cleanup(){
      if(frame!==undefined)caf(frame);
      clearTimeout(timer);clearTimeout(deadline);signal?.removeEventListener('abort',abort);
      stream?.getTracks().forEach(t=>t.stop());
    }
    function fail(message){
      if(settled)return;settled=true;cleanup();
      if(recorder?.state!=='inactive'){try{recorder.stop();}catch{}}
      reject(Error(message));
    }
    function abort(){fail('Recording canceled.');}
    function draw(){
      if(settled||recorder?.state!=='recording')return;
      try{render(animationFraction(now()-started,elapsed));}
      catch{fail('Could not render the animation.');return;}
      if(now()-started<elapsed)frame=raf(draw);
    }
    try{
      render(0);
      stream=canvas.captureStream(Math.min(30,Math.max(10,Number.isFinite(fps)?fps:24)));
      if(stream.getAudioTracks().length)throw Error('Only silent canvas recordings are allowed.');
      recorder=new Recorder(stream,{mimeType,videoBitsPerSecond:4_000_000});
      recorder.ondataavailable=e=>{if(!settled&&e.data?.size)chunks.push(e.data);};
      recorder.onerror=()=>fail('Browser could not encode the animation.');
      recorder.onstop=()=>{
        if(settled)return;settled=true;cleanup();
        const blob=new Blob(chunks,{type:'video/webm'});
        if(!blob.size)reject(Error('The browser returned an empty clip.'));
        else resolve(blob);
      };
      signal?.addEventListener('abort',abort,{once:true});
      recorder.start();started=now();frame=raf(draw);
      timer=setTimeout(()=>{
        if(settled)return;
        if(frame!==undefined)caf(frame);
        try{render(1);if(recorder.state==='recording')recorder.stop();}
        catch{fail('Could not finish the animation.');}
      },elapsed);
      deadline=setTimeout(()=>fail('The browser did not finish encoding the clip.'),elapsed+7000);
    }catch{fail('Could not start silent WebM recording.');}
  });
}
