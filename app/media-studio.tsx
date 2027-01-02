import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import {useStudioSavedState} from './studio-storage';
import { Image, WandSparkles, Download, SlidersHorizontal, RotateCw, RotateCcw, ShieldCheck, Brush, Clapperboard, Sparkles, X } from 'lucide-react';
import { PHOTO_FORMATS, validatePhoto, cropPlan, photoFilter, photoDefaults, seededRandom, posterSeed, generateImage, IMAGE_MODEL, MAX_PHOTO_PIXELS, recordVisualClip, webmRecorderType } from './media-tools.mjs';

// No uploaded image or design leaves the browser. Optional image inference is a separate, explicit BYOK operation.
const skins = [
  {name:'Aurora', ink:'#f6f4ff', colors:['#0c0922','#6549bf','#86f2dc']},
  {name:'Sunset', ink:'#fff9eb', colors:['#241129','#943c5e','#f5bb64']},
  {name:'Ocean', ink:'#f3fff9', colors:['#062333','#116777','#a3e9cd']},
  {name:'Graphite', ink:'#f5f6fd', colors:['#131723','#414c66','#dbe7ff']},
] as const;
const canvases = {square:[1080,1080],portrait:[1080,1350],landscape:[1600,900]} as const;
type Size = keyof typeof canvases;
type Theme = number;
type PhotoSettings = typeof photoDefaults;
const field:CSSProperties={display:'grid',gap:8};
const input:CSSProperties={width:'100%',padding:'11px 12px',border:'1px solid #ffffff20',borderRadius:10,background:'#0e102061',color:'var(--ink)'};
const panel:CSSProperties={padding:'clamp(15px,3vw,24px)',minWidth:0,display:'grid',gap:15,background:'#161829',borderRadius:18,border:'1px solid #ffffff17'};
const sub:CSSProperties={color:'var(--muted)',fontSize:'.87rem',lineHeight:1.5};
const action:CSSProperties={padding:'10px 15px',border:'1px solid #b6a2ff55',borderRadius:10,background:'#b6a2ff15',color:'#e1d9ff',minHeight:42,fontWeight:600};
const primary:CSSProperties={...action,color:'#171329',background:'#b6a2ff',borderColor:'#b6a2ff'};
const grid:CSSProperties={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:16};
const preview:CSSProperties={minHeight:235,display:'grid',placeItems:'center',background:'#0c0e19',borderRadius:14,border:'1px solid #ffffff12',padding:12,overflow:'hidden'};
const canvasStyle:CSSProperties={maxWidth:'100%',maxHeight:'min(62vh,550px)',width:'auto',height:'auto',objectFit:'contain'};
function download(blob:Blob,name:string){
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function saveCanvas(canvas:HTMLCanvasElement|null,name:string){
  if(!canvas)return;
  canvas.toBlob(blob=>{if(blob)download(blob,name);},'image/png');
}
function fitLine(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,maxSize:number,color:string,weight=700){
  let size=maxSize;
  ctx.fillStyle=color;ctx.textBaseline='middle';ctx.font=weight+' '+size+'px Inter, sans-serif';
  while(size>12&&ctx.measureText(text).width>width){size-=2;ctx.font=weight+' '+size+'px Inter, sans-serif';}
  ctx.fillText(text,x,y,width);
}
function renderPoster(canvas:HTMLCanvasElement, title:string, tagline:string, theme:Theme, size:Size, motif:'orbit'|'mountains'|'waves',variation:number,motion=0){
  const [w,h]=canvases[size];if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const palette=skins[theme], [dark,mid,light]=palette.colors;
  const rand=seededRandom(posterSeed(title+'|'+tagline+'|'+theme+'|'+variation));
  const phase=motion*Math.PI*2;
  const g=ctx.createLinearGradient(0,h,w,0);g.addColorStop(0,dark);g.addColorStop(.65,mid);g.addColorStop(1,light);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const haze=ctx.createRadialGradient(w*(.73+.12*Math.sin(phase)),h*.25,0,w*(.73+.12*Math.sin(phase)),h*.25,w*.62);
  haze.addColorStop(0,light+'c0');haze.addColorStop(1,dark+'00');ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);
  ctx.save();ctx.globalAlpha=.42;
  if(motif==='orbit'){
    for(let i=0;i<11;i++){ctx.beginPath();ctx.ellipse(w*.72,h*.37,Math.max(35,w*(.1+i*.034)),h*(.075+i*.024),-.42+.18*Math.sin(phase),0,2*Math.PI);ctx.strokeStyle=i%3===0?light:palette.ink;ctx.lineWidth=1.5+i*.25;ctx.stroke();}
  }else if(motif==='mountains'){
    for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(0,h);for(let x=0;x<=w+100;x+=w/10)ctx.lineTo(x,h*(.15+i*.09+rand()*.25));ctx.lineTo(w,h);ctx.closePath();ctx.fillStyle=i%2?mid:dark;ctx.fill();}
  }else {
    for(let i=0;i<12;i++){ctx.beginPath();ctx.moveTo(0,h*(.08+i*.045));for(let x=0;x<=w;x+=8){ctx.lineTo(x,h*(.08+i*.045)+Math.sin(x/w*9+i*.38+phase)*h*.09);}ctx.strokeStyle=i%3?palette.ink:light;ctx.lineWidth=2.5;ctx.stroke();}
  }
  for(let i=0;i<115;i++){ctx.fillStyle=palette.ink;ctx.beginPath();ctx.arc((rand()*w+Math.sin(phase+i)*w*.013+w)%w,rand()*h*.72,rand()*2.4+.35,0,Math.PI*2);ctx.fill();}
  ctx.restore();
  const bottom=ctx.createLinearGradient(0,h*.48,0,h);bottom.addColorStop(0,dark+'00');bottom.addColorStop(1,dark);ctx.fillStyle=bottom;ctx.fillRect(0,h*.48,w,h*.52);
  ctx.fillStyle=light;ctx.fillRect(w*.075,h*.70,w*.09,4);
  fitLine(ctx,title.trim()||'Untitled',w*.075,h*.79,w*.85,Math.min(w*.089,h*.092),palette.ink,800);
  fitLine(ctx,tagline.trim(),w*.075,h*.88,w*.85,Math.min(w*.034,h*.037),palette.ink,450);
}
function Slider({label,value,min,max,unit,onChange}:{label:string,value:number,min:number,max:number,unit?:string,onChange:(n:number)=>void}){
  return <label style={field}><span style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:'.9rem'}}>{label}<strong>{value}{unit||'%'}</strong></span><input style={{width:'100%',accentColor:'#b6a2ff'}} type="range" min={min} max={max} value={value} onChange={e=>onChange(Number(e.target.value))}/></label>;
}
function PosterEditor(){
  const [title,setTitle]=useStudioSavedState('design.title','Into the aurora'),[tagline,setTagline]=useStudioSavedState('design.tagline','Create something extraordinary');
  const [theme,setTheme]=useStudioSavedState<Theme>('design.theme',0),[size,setSize]=useStudioSavedState<Size>('design.size','square'),[motif,setMotif]=useStudioSavedState<'orbit'|'mountains'|'waves'>('design.motif','orbit'),[variation,setVariation]=useStudioSavedState('design.variation',0);
  const canvas=useRef<HTMLCanvasElement>(null), clipRequest=useRef<AbortController|null>(null);
  const [recording,setRecording]=useState(false),[clipError,setClipError]=useState(''),[clip,setClip]=useState<Blob|null>(null);
  useEffect(()=>()=>{clipRequest.current?.abort();},[]);
  useEffect(()=>{if(canvas.current&&!recording)renderPoster(canvas.current,title,tagline,theme,size,motif,variation)},[title,tagline,theme,size,motif,variation,recording]);
  const createClip=async()=>{
    if(!canvas.current||clipRequest.current)return;
    const target=canvas.current,controller=new AbortController();clipRequest.current=controller;setRecording(true);setClipError('');setClip(null);
    try{const result=await recordVisualClip(target,(phase:number)=>renderPoster(target,title,tagline,theme,size,motif,variation,phase),controller.signal);if(!controller.signal.aborted)setClip(result);}
    catch(e){setClipError(e instanceof Error?e.message:'Could not record clip.');}
    finally{clipRequest.current=null;setRecording(false);}
  };
  return <div style={grid}>
    <div style={panel}><h3><Brush size={18} style={{verticalAlign:'middle',marginRight:7}}/>Design canvas</h3><p style={sub}>Create original abstract posters, profile graphics and covers from your text. This is a free, procedural design tool, not an AI image model.</p>
    <label style={field}>Headline <input maxLength={100} style={input} disabled={recording} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label style={field}>Subtitle <input maxLength={140} style={input} disabled={recording} value={tagline} onChange={e=>setTagline(e.target.value)}/></label>
    <label style={field}>Canvas <select value={size} style={input} disabled={recording} onChange={e=>setSize(e.target.value as Size)}><option value="square">Square · 1080 × 1080</option><option value="portrait">Portrait · 1080 × 1350</option><option value="landscape">Landscape · 1600 × 900</option></select></label>
    <label style={field}>Motif <select value={motif} style={input} disabled={recording} onChange={e=>setMotif(e.target.value as typeof motif)}><option value="orbit">Orbital rings</option><option value="mountains">Layered mountains</option><option value="waves">Flowing waves</option></select></label>
    <div style={{display:'grid',gap:8}}><span>Color palette</span><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{skins.map((skin,i)=><button type="button" key={skin.name} disabled={recording} aria-pressed={theme===i} onClick={()=>setTheme(i)} style={{...action,flex:1,minWidth:66,fontSize:'.8rem',background:'linear-gradient(120deg,'+skin.colors[0]+','+skin.colors[1]+')',borderColor:theme===i?'#cabaef':'#ffffff25'}}>{skin.name}</button>)}</div></div>
    <button type="button" style={action} disabled={recording} onClick={()=>setVariation(i=>i+1)}><Sparkles size={17}/> New variation</button>
    </div>
    <div style={panel}><div style={preview}><canvas aria-label="Generated abstract poster preview" ref={canvas} style={canvasStyle}/></div><button type="button" style={primary} disabled={recording} onClick={()=>saveCanvas(canvas.current,'veyra-design.png')}><Download size={17}/> Export PNG</button><div style={{display:'grid',gap:9,borderTop:'1px solid #ffffff15',paddingTop:12}}><strong style={{display:'flex',gap:7,alignItems:'center'}}><Clapperboard size={18}/> Motion clip</strong><p style={sub}>Animate this graphic as a silent, three-second WebM loop. No AI video model or audio recording.</p>
      {recording?<button type="button" style={action} onClick={()=>clipRequest.current?.abort()}>Cancel recording</button>:<button type="button" style={action} disabled={!webmRecorderType()} onClick={createClip}>Render motion clip</button>}
      {recording&&<p role="status" style={sub}>Recording the animated canvas… Keep this tab open.</p>}
      {!webmRecorderType()&&<small style={sub}>WebM recording is unavailable in this browser.</small>}
      {clipError&&<p role="alert" style={{color:'#ffafb9',fontSize:'.85rem'}}>{clipError}</p>}
      {clip&&<button type="button" style={primary} onClick={()=>download(clip,'veyra-motion.webm')}><Download size={17}/> Save WebM clip</button>}</div><p style={sub}>Rendered on this device. Nothing is sent to a provider.</p></div>
  </div>;
}
function PhotoEditor(){
  const [settings,setSettings]=useState<PhotoSettings>({...photoDefaults}),[name,setName]=useState(''),[error,setError]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[dimensions,setDimensions]=useState('');
  const canvas=useRef<HTMLCanvasElement>(null),bitmap=useRef<ImageBitmap|null>(null),uploadId=useRef(0),fileInput=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>{uploadId.current++;bitmap.current?.close();bitmap.current=null;},[]);
  const change=async(e:ChangeEvent<HTMLInputElement>)=>{
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    const id=++uploadId.current;setBusy(true);setError('');
    try{
      validatePhoto(file);
      const image=await createImageBitmap(file,{imageOrientation:'from-image'});
      if(id!==uploadId.current){image.close();return;}
      if(image.width*image.height>MAX_PHOTO_PIXELS){image.close();throw Error('Choose an image under 32 megapixels.');}
      bitmap.current?.close();bitmap.current=image;setReady(true);setName(file.name);setSettings({...photoDefaults});
    }catch(e){if(id===uploadId.current)setError(e instanceof Error?e.message:'Could not open the image.');}
    finally{if(id===uploadId.current)setBusy(false);}
  };
  useEffect(()=>{
    const image=bitmap.current,c=canvas.current;if(!ready||!image||!c)return;
    try {
      const p=cropPlan(image.width,image.height,settings.format,settings.zoom,settings.rotation);
      c.width=p.width;c.height=p.height;const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas is not available.');
      ctx.translate(p.width/2,p.height/2);ctx.rotate(settings.rotation*Math.PI/180);ctx.scale(settings.flip?-1:1,1);
      ctx.filter=photoFilter(settings);ctx.drawImage(image,p.sx,p.sy,p.sw,p.sh,-p.dw/2,-p.dh/2,p.dw,p.dh);
      setDimensions(p.width+' × '+p.height);
    }catch(e){setError(e instanceof Error?e.message:'Could not render the image.');}
  },[settings,ready,name]);
  const update=(key:keyof PhotoSettings,value:any)=>setSettings(s=>({...s,[key]:value}));
  const clear=()=>{uploadId.current++;bitmap.current?.close();bitmap.current=null;setReady(false);setBusy(false);setError('');setName('');setDimensions('');setSettings({...photoDefaults});};
  return <div style={grid}><div style={panel}><h3><SlidersHorizontal size={18} style={{verticalAlign:'middle',marginRight:7}}/>Photo adjustments</h3><p style={sub}>Upload your own image. Crop, resize, rotate, and adjust colors locally. Original files are unchanged.</p>
    <input ref={fileInput} type="file" accept={PHOTO_FORMATS.join(',')} onChange={change} style={{display:'none'}}/>
    <button type="button" style={action} disabled={busy} onClick={()=>fileInput.current?.click()}><Image size={17}/>{busy?'Opening image…':ready?'Change photo':'Choose image'}</button>
    {name&&<p style={{...sub,overflowWrap:'anywhere'}}>{name}</p>}
    {error&&<p role="alert" style={{color:'#ffafba',fontSize:'.85rem'}}>{error}</p>}
    {ready&&<><label style={field}>Crop <select style={input} value={settings.format} onChange={e=>update('format',e.target.value)}><option value="original">Original aspect ratio</option><option value="square">Square (1:1)</option><option value="portrait">Portrait (4:5)</option><option value="wide">Wide (16:9)</option></select></label>
    <Slider label="Zoom" value={settings.zoom} min={100} max={200} onChange={n=>update('zoom',n)}/>
    <Slider label="Brightness" value={settings.brightness} min={40} max={160} onChange={n=>update('brightness',n)}/>
    <Slider label="Contrast" value={settings.contrast} min={40} max={160} onChange={n=>update('contrast',n)}/>
    <Slider label="Saturation" value={settings.saturation} min={0} max={200} onChange={n=>update('saturation',n)}/>
    <Slider label="Grayscale" value={settings.grayscale} min={0} max={100} onChange={n=>update('grayscale',n)}/>
    <div style={{display:'flex',flexWrap:'wrap',gap:8}}><button type="button" style={action} onClick={()=>update('rotation',(settings.rotation+90)%360)}><RotateCw size={16}/> Rotate</button><button type="button" style={action} aria-pressed={settings.flip} onClick={()=>update('flip',!settings.flip)}>Mirror</button><button type="button" style={action} onClick={()=>setSettings({...photoDefaults})}><RotateCcw size={16}/> Reset</button><button type="button" style={action} onClick={clear}><X size={16}/> Clear</button></div></>}
  </div><div style={panel}><div style={preview}>{ready?<canvas style={canvasStyle} ref={canvas} aria-label="Edited photo preview"/>:<div style={{textAlign:'center',padding:20,color:'var(--muted)'}}><Image size={40}/><p>Choose a portrait, wallpaper or other image to get started.</p><small>PNG · JPEG · WebP, up to 20 MiB</small></div>}</div>
    <button type="button" disabled={!ready||busy} style={primary} onClick={()=>saveCanvas(canvas.current,'veyra-edited.png')}><Download size={17}/> Export edited PNG</button>
    <p style={sub}>{dimensions&&dimensions+' px · '}Exports are bounded to 2,048 pixels on the longest side. No upload or storage.</p></div></div>;
}
function AiImages(){
  const [key,setKey]=useState(''),[prompt,setPrompt]=useStudioSavedState('images.prompt',''),[size,setSize]=useStudioSavedState('images.size','1024x1024'),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<Blob|null>(null),[url,setUrl]=useState('');
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>{request.current?.abort();},[]);
  useEffect(()=>{if(!result){setUrl('');return;}const imageURL=URL.createObjectURL(result);setUrl(imageURL);return ()=>URL.revokeObjectURL(imageURL);},[result]);
  const run=async()=>{
    if(request.current||!consent||!key.trim()||!prompt.trim())return;
    const controller=new AbortController();request.current=controller;setBusy(true);setConsent(false);setError('');setResult(null);
    try{const image=await generateImage({key,prompt,size,confirmed:true,signal:controller.signal});if(!controller.signal.aborted)setResult(image);}
    catch(e){setError(controller.signal.aborted?'Stopped waiting. The provider may still charge for a request accepted before cancellation.':e instanceof Error?e.message:'Could not generate the image.');}
    finally{if(request.current===controller){request.current=null;setBusy(false);}}
  };
  return <div style={grid}><div style={panel}><h3><WandSparkles size={18} style={{verticalAlign:'middle',marginRight:7}}/>AI image inference</h3>
    <p style={sub}>Optional direct OpenAI connection. You need your own compatible API key and billing or eligible credits. Veyra does not supply free API access.</p>
    <label style={field}>Your OpenAI API key<input style={input} type="password" autoComplete="off" maxLength={4096} value={key} onChange={e=>{setKey(e.target.value);setConsent(false);}} placeholder="Enter only on a trusted installation" disabled={busy}/></label>
    <label style={field}>Describe your image<textarea style={{...input,minHeight:105,resize:'vertical'}} maxLength={4000} value={prompt} onChange={e=>{setPrompt(e.target.value);setConsent(false);}} placeholder="A luminous city garden at dusk, illustrated with soft watercolor…" disabled={busy}/></label>
    <label style={field}>Aspect ratio<select style={input} value={size} onChange={e=>{setSize(e.target.value);setConsent(false);}} disabled={busy}><option value="1024x1024">Square (1024 × 1024)</option><option value="1536x1024">Landscape (1536 × 1024)</option><option value="1024x1536">Portrait (1024 × 1536)</option></select></label>
    <p style={sub}>Model: {IMAGE_MODEL} · one PNG · low quality. Prompt and key go directly to the provider over HTTPS, not to Veyra’s server. Provider policies and charges apply; the key is held in this component only.</p>
    <a href="https://openai.com/api/pricing/" rel="noreferrer" target="_blank" style={{color:'var(--accent)',fontSize:'.86rem'}}>Check provider pricing</a>
    <label style={{display:'flex',alignItems:'flex-start',gap:8,fontSize:'.9rem'}}><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)} style={{marginTop:5,accentColor:'#b6a2ff'}}/> I authorize one potentially billed request to generate this image.</label>
    <button type="button" style={primary} disabled={busy||!consent||!key.trim()||!prompt.trim()} onClick={run}><Sparkles size={17}/>{busy?'Generating…':'Generate one image'}</button>
    {busy?<button type="button" style={action} onClick={()=>request.current?.abort()}>Stop waiting</button>:<button type="button" style={action} onClick={()=>{setKey('');setConsent(false);setError('');}}>Clear key</button>}
    {error&&<p role="alert" style={{color:'#ffafb9',fontSize:'.85rem'}}>{error}</p>}
    </div><div style={panel}><div style={preview}>{url?<img src={url} alt="Generated image preview" style={canvasStyle}/>:<div style={{textAlign:'center',color:'var(--muted)',padding:20}}><Sparkles size={40}/><p>Image results will appear here.</p><small>No sample result or usage balance is fabricated.</small></div>}</div>
    <button type="button" style={primary} disabled={!result||busy} onClick={()=>result&&download(result,'veyra-ai-image.png')}><Download size={17}/> Save generated PNG</button>
    <button type="button" style={action} disabled={!result} onClick={()=>setResult(null)}><X size={16}/> Clear result</button>
    <p style={sub}>Requests can fail for provider limits, account access, or browser CORS restrictions. No automatic retries or alternative paid calls.</p></div></div>;
}
export function MediaStudio({initialTab='design',singleMode=false}:{initialTab?:'design'|'photo'|'ai';singleMode?:boolean}={}){
  const [tab,setTab]=useState<'design'|'photo'|'ai'>(initialTab);
  return <div className="studio-suite-panel" style={{display:'grid',gap:18,maxWidth:'100%',width:'100%'}}>
    {!singleMode&&<div style={{display:'grid',gap:8}}><span style={{color:'var(--accent)',fontSize:'.76rem',letterSpacing:'.13em',fontWeight:700}}>MEDIA STUDIO</span><h2 style={{fontSize:'clamp(1.6rem,3vw,2.4rem)'}}>Create and edit visuals.</h2><p style={sub}>Build a poster, adjust a photo, or optionally connect a real image generation model.</p></div>}
    {!singleMode&&<div role="group" aria-label="Media tools" style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      {([{id:'design',label:'Design canvas',Icon:Brush},{id:'photo',label:'Photo editor',Icon:Image},{id:'ai',label:'AI image generation',Icon:WandSparkles}] as const).map(({id,label,Icon})=><button key={id} type="button" style={tab===id?primary:action} onClick={()=>setTab(id)} aria-pressed={tab===id}><Icon size={18}/>{label}</button>)}
    </div>}
    {tab==='design'?<PosterEditor/>:tab==='photo'?<PhotoEditor/>:<AiImages/>}
    {!singleMode&&<div style={{...panel,gridTemplateColumns:'auto 1fr',alignItems:'start'}}><Clapperboard size={22} color="var(--accent)"/><div><strong>AI video studio · planned</strong><p style={sub}>The design canvas above can export silent animated graphics. No AI video model is connected. AI video and photo-to-motion generation require a compatible provider and a validated cost and privacy flow; no dummy generation is advertised.</p></div></div>}
    <p style={{...sub,display:'flex',gap:8,alignItems:'flex-start'}}><ShieldCheck size={17}/> Media assets and editor input are held in the open component only. Download the files you want to keep before switching tools or navigating away.</p>
  </div>;
}
