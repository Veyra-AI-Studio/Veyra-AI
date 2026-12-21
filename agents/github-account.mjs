// Device tokens exist only during a single identity lookup. No tokens in SQLite, logs or client responses.
const endpoint = 'https://api.githubcopilot.com/mcp/';
async function read(response, id) {
  const events = response.headers.get('content-type')?.startsWith('text/event-stream');
  if (!response.ok || !response.body) throw Error('Unavailable');
  const reader = response.body.getReader();
  let bytes = 0, text = '';
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((bytes += value.length) > 128000) throw Error('Response too large');
      text += decoder.decode(value, { stream:true });
      if (events && id !== undefined) {
        const frames = text.split(/\r?\n\r?\n/);
        text = frames.pop();
        for (const frame of frames) {
          const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5)).join('\n');
          if (data.trim()) {
            const message = JSON.parse(data);
            if (message.id === id) return message;
          }
        }
      }
    }
  } finally { await reader.cancel().catch(() => {}); }
  return JSON.parse(text + decoder.decode());
}

async function githubIdentity(token, fetcher) {
  const headers = { 'Content-Type':'application/json', Accept:'application/json, text/event-stream',
    Authorization:'Bearer ' + token, 'X-MCP-Readonly':'true', 'X-MCP-Tools':'get_me' };
  const signal = AbortSignal.timeout(12000);
  async function rpc(id, method, params) {
    const response = await fetcher(endpoint,{ method:'POST', headers:{...headers}, redirect:'error',
      credentials:'omit', signal, body:JSON.stringify({jsonrpc:'2.0',id,method,params}) });
    if (!response.ok) throw Error('MCP unavailable');
    if (id === undefined) { await response.body?.cancel(); return; }
    if (id === 1 && response.headers.has('mcp-session-id'))
      headers['Mcp-Session-Id'] = response.headers.get('mcp-session-id');
    const message = await read(response, id);
    if (message.jsonrpc !== '2.0' || message.id !== id || message.error || !message.result)
      throw Error('Invalid MCP response');
    return message.result;
  }
  const init = await rpc(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},
    clientInfo:{name:'veyra',version:'1.7.0'}});
  if (!['2025-06-18','2025-03-26','2025-11-25'].includes(init.protocolVersion) || !init.capabilities?.tools)
    throw Error('Unsupported MCP version');
  headers['MCP-Protocol-Version'] = init.protocolVersion;
  await rpc(undefined,'notifications/initialized',{});
  const result = await rpc(2,'tools/call',{name:'get_me',arguments:{}});
  if (result.isError) throw Error('Profile unavailable');
  const data = result.structuredContent || JSON.parse(result.content.find(part => part.type === 'text').text);
  if (typeof data.login !== 'string' || !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(data.login)) throw Error('No account');
  return data.login;
}

export function githubAccounts(client, fetcher = fetch, clock = Date.now) {
  const sessions = new Map();
  const starts = new Map();
  const post = async (path, fields) => read(await fetcher('https://github.com/login/' + path, {
    method:'POST', redirect:'error', credentials:'omit', signal:AbortSignal.timeout(10000),
    headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({client_id:client,...fields}).toString(),
  }));
  return async (owner, action) => {
    if (!client) return {state:'disabled'};
    const now = clock();
    for (const [user, session] of sessions) if (session.expires <= now) sessions.delete(user);
    const entry = sessions.get(owner);
    if (action === 'disconnect') { sessions.delete(owner); return {state:'idle'}; }
    if (action === 'start' && !entry) {
      if ((starts.get(owner) || 0) > now) throw Error('Wait before reconnecting');
      starts.set(owner, now + 60000);
      const pending = {expires:now + 15000, busy:true};
      sessions.set(owner,pending);
      try {
        const code = await post('device/code',{scope:''});
        if (!/^[A-Z0-9-]{6,16}$/.test(code.user_code) || typeof code.device_code !== 'string' || !code.device_code ||
            !Number.isInteger(code.interval) || !Number.isInteger(code.expires_in)) throw Error('Invalid device code');
        if (sessions.get(owner) !== pending) return {state:'idle'};
        const interval = Math.max(5, code.interval)*1000;
        sessions.set(owner,{code:code.device_code,userCode:code.user_code,interval,next:now+interval,
          expires:now+Math.min(900,code.expires_in)*1000});
        return {state:'pending',code:code.user_code};
      } catch (e) { if (sessions.get(owner) === pending) sessions.delete(owner); throw e; }
    }
    if (!entry) return {state:'idle'};
    if (entry.login) return {state:'linked',login:entry.login};
    if (entry.busy) return {state:'busy'};
    if (action !== 'check' || now < entry.next) return {state:'pending',code:entry.userCode};
    entry.busy = true;
    try {
      const auth = await post('oauth/access_token',{device_code:entry.code,grant_type:'urn:ietf:params:oauth:grant-type:device_code'});
      if (sessions.get(owner) !== entry) return {state:'idle'};
      if (['authorization_pending','slow_down'].includes(auth.error)) {
        if (auth.error === 'slow_down') entry.interval += 5000;
        entry.next = clock()+entry.interval;
        return {state:'pending',code:entry.userCode};
      }
      if (auth.scope !== '' || !/^gho_[A-Za-z0-9_]+$/.test(auth.access_token)) throw Error('Unexpected scope');
      const login = await githubIdentity(auth.access_token,fetcher);
      if (sessions.get(owner) !== entry || entry.expires <= clock()) return {state:'idle'};
      sessions.set(owner,{login,expires:clock()+3600000});
      return {state:'linked',login};
    } catch (e) { if (sessions.get(owner) === entry) sessions.delete(owner); throw e; }
    finally { entry.busy = false; }
  };
}
