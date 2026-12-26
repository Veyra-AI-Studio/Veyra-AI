// OpenAI's documented Responses API coding integration. No shell tools, server
// API key, ChatGPT account token or desktop session are used by this adapter.
export const isCodingModel = (id: string) => /^(?:gpt-6\.2-sol|gpt-6\.3-astra|gpt-5\.3-codex)(?:$|-\d{4}-\d{2}-\d{2}$)/.test(id);
type Turn = {role:string;content:string};
export async function requestCoding(key:string, model:string, turns:Turn[], signal?:AbortSignal, update?:(text:string)=>void, request=fetch){
  if (!key || !isCodingModel(model)) throw Error('Connect a supported OpenAI coding model with your provider API key.');
  const deadline = AbortSignal.timeout(180000);
  const response = await request('https://api.openai.com/v1/responses',{
    method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    signal:signal?AbortSignal.any([signal,deadline]):deadline,
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
    body:JSON.stringify({model,store:false,max_output_tokens:4096,reasoning:{effort:'medium'},input:turns,stream:false})
  });
  if(!response.ok) throw Error('OpenAI returned '+response.status+'. Check your key, model access and API quota.');
  const data = await response.json();
  const text=Array.isArray(data?.output)?data.output.flatMap((item:any)=>item.type==='message'&&Array.isArray(item.content)?item.content.filter((x:any)=>x.type==='output_text'&&typeof x.text==='string').map((x:any)=>x.text):[]).join('\n'):'';
  if(data?.status==='incomplete') throw Error('OpenAI reached the output limit. Try a shorter request.');
  if(data?.status!=='completed'||!text.trim()) throw Error('OpenAI did not return a completed text response.');
  update?.(text);
  return text;
}
