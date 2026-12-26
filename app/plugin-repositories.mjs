// Public read-only GitHub repository references. No tokens, clone, or code execution.
const ownerPattern=/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const repoPattern=/^[a-zA-Z0-9_.-]{1,100}$/;
export function repositoryRef(input) {
  if(typeof input!=='string'||input.length>250)throw Error('Enter a GitHub repository URL.');
  let value=input.trim();
  if(value.startsWith('github.com/'))value='https://'+value;
  if(value.startsWith('https://')){
    let url;
    try{url=new URL(value)}catch{throw Error('Enter a valid GitHub repository URL.')}
    if(url.origin!=='https://github.com'||url.username||url.password||url.search||url.hash||url.port)throw Error('Use a public github.com repository URL, without extra link parameters.');
    const path=url.pathname;
    if(value!=='https://github.com'+path)throw Error('Use an exact GitHub repository URL.');
    value=path.replace(/^\//,'').replace(/\/$/,'');
  }
  const parts=value.split('/');
  if(parts.length!==2||!ownerPattern.test(parts[0])||!repoPattern.test(parts[1])||['.','..'].includes(parts[1]))throw Error('Use github.com/owner/repository or owner/repository.');
  return {fullName:parts.join('/'),key:parts.join('/').toLowerCase(),url:'https://github.com/'+parts.join('/')};
}
function record(data,expected){
  if(!data||typeof data!=='object'||data.private!==false)throw Error('Only public repositories can be linked.');
  const ref=repositoryRef(data.full_name);
  if(ref.key!==expected.key)throw Error('The repository returned by GitHub did not match.');
  return {fullName:ref.fullName,url:ref.url,description:typeof data.description==='string'?data.description.slice(0,280):'',language:typeof data.language==='string'?data.language.slice(0,40):'',stars:Number.isSafeInteger(data.stargazers_count)&&data.stargazers_count>=0?data.stargazers_count:0};
}
export async function lookupPublicRepository(input,fetcher=fetch){
  const ref=repositoryRef(input);
  const res=await fetcher('https://api.github.com/repos/'+ref.fullName,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(10000)});
  if(res.status===404)throw Error('Repository not found or not public.');
  if([403,429].includes(res.status))throw Error('GitHub rate limit or access restriction. Try again later.');
  if(!res.ok)throw Error('GitHub could not verify this repository.');
  return record(await res.json(),ref);
}
export function loadRepositoryLinks(raw){
  try{
    if(typeof raw!=='string'||raw.length>40000)return [];
    const list=JSON.parse(raw);
    if(!Array.isArray(list)||list.length>20)return [];
    const keys=new Set();
    return list.map(item=>{
      const ref=repositoryRef(item.fullName);
      if(keys.has(ref.key)||item.url!==ref.url)throw Error('Invalid saved link');
      keys.add(ref.key);
      return record({private:false,full_name:ref.fullName,description:item.description,language:item.language,stargazers_count:item.stars},ref);
    });
  }catch{return []}
}
