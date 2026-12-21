'use strict';
(() => {
  const BASE='https://veyra-public-support.lowtidecoder.workers.dev';
  const TOPICS=new Set(['local-chat','self-host','echo','project-issues','cerberus-open','cerberus-privacy','music-playback','music-queue','music-lavalink']);
  const byId=id=>document.getElementById(id);
  const form=byId('demo-form'),topic=byId('demo-topic'),status=byId('demo-status'),output=byId('demo-output'),links=byId('demo-sources');
  let active=null;
  const endpoint=id=>BASE+'/v1/demo/'+id;
  const showRequest=()=>{byId('demo-url').textContent=TOPICS.has(topic.value)?'GET '+endpoint(topic.value):'';};
  function source(item){
    try {
      const url=new URL(item?.url);
      const github=url.hostname==='github.com'&&/^\/lowtidecoder\/(?:veyra-ai|veyra-echo|cerberus-music)(?:\/|$)/i.test(url.pathname);
      const ticket=url.hostname==='cerberustickets.wispbyte.app'&&url.pathname==='/'&&['#commands','#privacy'].includes(url.hash);
      if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||!github&&!ticket)return null;
      return {title:typeof item.title==='string'?item.title.slice(0,180):'Official documentation',url:url.href};
    }catch{return null;}
  }
  function render(data,id){
    if(data?.version!=='1'||data.matched!==true||data.id!==id||typeof data.question!=='string'||typeof data.answer!=='string'||!Array.isArray(data.sources))throw new Error('bad-response');
    const safe={version:'1',matched:true,id,question:data.question.slice(0,350),answer:data.answer.slice(0,3000),sources:data.sources.slice(0,8).map(source).filter(Boolean)};
    byId('demo-question').textContent=safe.question;
    byId('demo-answer').textContent=safe.answer;
    byId('demo-json').textContent=JSON.stringify(safe,null,2);
    links.replaceChildren();
    for(const row of safe.sources){
      const a=document.createElement('a'),li=document.createElement('li');
      a.href=row.url;a.textContent=row.title;li.append(a);links.append(li);
    }
    output.hidden=false;
  }
  topic.addEventListener('change',()=>{
    active?.abort();active=null;status.textContent='';output.hidden=true;showRequest();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const id=topic.value;
    if(!TOPICS.has(id))return;
    active?.abort();
    const controller=new AbortController();active=controller;
    output.hidden=true;status.textContent='Looking up this public topic…';
    let timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;controller.abort();},8000);
    try{
      const response=await fetch(endpoint(id),{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
      if(active!==controller)return;
      if(response.status===429){
        const retry=Number(response.headers.get('retry-after'));
        status.textContent=Number.isFinite(retry)&&retry>0&&retry<=300?'Too many requests. Try again in '+retry+' seconds.':'Too many requests. Try again shortly.';
        return;
      }
      if(!response.ok)throw new Error('failed-request');
      const raw=await response.text();
      if(active!==controller)return;
      if(raw.length>16384)throw new Error('response-too-large');
      render(JSON.parse(raw),id);status.textContent='Published FAQ answer received.';
    }catch{
      if(active===controller){status.textContent=timedOut?'The request timed out. Try again.':'The live demo couldn’t load an answer. Try again or check service health.';}
    }finally{clearTimeout(timer);if(active===controller)active=null;}
  });
  showRequest();form.hidden=false;
})();
