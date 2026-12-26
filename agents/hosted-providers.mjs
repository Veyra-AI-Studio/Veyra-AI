// Fixed server-side endpoints: callers can never choose a URL or supply a hosted key.
export const PRODUCTION_SERVICE='srv-dcj1srmc6qcc73a2e7n0';
const providers=Object.freeze([
 {id:'openai',name:'OpenAI',key:'OPENAI_API_KEY',modelVar:'OPENAI_MODEL',model:'gpt-5.4-mini'},
 {id:'anthropic',name:'Claude',key:'ANTHROPIC_API_KEY',modelVar:'ANTHROPIC_MODEL',model:'claude-haiku-5-5',url:'https://api.anthropic.com/v1/messages',format:'anthropic'},
 {id:'gemini',name:'Gemini',key:'GEMINI_API_KEY',modelVar:'GEMINI_MODEL',model:'gemini-3.8-flash',url:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'},
 {id:'deepseek',name:'DeepSeek',key:'DEEPSEEK_API_KEY',modelVar:'DEEPSEEK_MODEL',model:'deepseek-flash',url:'https://api.deepseek.com/chat/completions'},
 {id:'groq',name:'Groq',key:'GROQ_API_KEY',modelVar:'GROQ_MODEL',model:'openai/gpt-oss-120b',url:'https://api.groq.com/openai/v1/chat/completions'},
 {id:'mistral',name:'Mistral',key:'MISTRAL_API_KEY',modelVar:'MISTRAL_MODEL',model:'mistral-small-latest',url:'https://api.mistral.ai/v1/chat/completions'},
 {id:'openrouter',name:'OpenRouter',key:'OPENROUTER_API_KEY',modelVar:'OPENROUTER_MODEL',model:'openrouter/free',url:'https://openrouter.ai/api/v1/chat/completions'}
].map(Object.freeze));
const production=env=>env.RENDER==='true'&&env.RENDER_SERVICE_ID===PRODUCTION_SERVICE;
function get(env,id){
 if(!production(env))return;
 const p=providers.find(p=>p.id===id);
 const key=p&&env[p.key];
 if(typeof key!=='string'||!key.trim())return;
 const model=env[p.modelVar]||p.model;
 if(typeof model!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,199}$/.test(model))return;
 return {...p,model,secret:key.trim()};
}
export function hostedProviders(env){
 return providers.flatMap(p=>{const c=get(env,p.id);return c?[{id:c.id,name:c.name,model:c.model}]:[];});
}
export async function hostedReply({env,provider,messages,instructions,signal,fetcher=fetch}){
 const p=get(env,provider);
 if(!p||!p.url)return {ok:false,status:503};
 const anthropic=p.format==='anthropic';
 const headers=anthropic?{'x-api-key':p.secret,'anthropic-version':'2023-06-01','Content-Type':'application/json'}:
 {Authorization:'Bearer '+p.secret,'Content-Type':'application/json'};
 const body=anthropic?{model:p.model,system:instructions,messages,max_tokens:1400}:
 {model:p.model,messages:[{role:'system',content:instructions},...messages],...(p.id==='groq'?{max_completion_tokens:1400}:{max_tokens:1400}),...(p.id==='deepseek'?{thinking:{type:'disabled'}}:{})};
 try{
  const r=await fetcher(p.url,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal});
  if(!r.ok){await r.body?.cancel();return {ok:false,status:r.status===429?429:502};}
  const data=await r.json();
  const text=anthropic?data?.content?.filter(b=>b.type==='text').map(b=>b.text).join('\n'):data?.choices?.[0]?.message?.content;
  return typeof text==='string'&&text.trim()?{ok:true,text:text.trim()}:{ok:false,status:502};
 }catch{return {ok:false,status:502};}
}
