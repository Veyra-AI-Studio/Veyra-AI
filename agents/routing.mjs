import { openAINext } from './openai.mjs';
import { safeReplyText } from './provider-response.mjs';

function positive(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw Error('Invalid agent budget configuration');
  return n;
}

export function fallbackModel(env) {
  const name = env.VEYRA_AGENT_FALLBACK_MODEL;
  return env.OPENROUTER_API_KEY && /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(name || '') &&
    env.VEYRA_AGENT_FALLBACK_TOOLS === 'true' ? name : undefined;
}

// One router per run. A provider switch is possible only before any successful response.
export function routedNext({key,model,instructions,env,consent=false,fetcher=fetch}) {
  const backup = consent && fallbackModel(env);
  let remaining = env.VEYRA_AGENT_MAX_USD ? positive(env.VEYRA_AGENT_MAX_USD) : Infinity;
  let alternate = false;
  async function send(options, useBackup) {
    const body = JSON.parse(options.body);
    if (useBackup) {
      body.model = backup;
      delete body.include;
      body.provider = { require_parameters:true, allow_fallbacks:false };
    }
    const payload = JSON.stringify(body);
    if (Number.isFinite(remaining)) {
      const prefix = useBackup ? 'VEYRA_FALLBACK_' : 'VEYRA_PRIMARY_';
      // Charge a conservative estimate before each request, including failed attempts.
      const input = new TextEncoder().encode(payload).length + 1024;
      const estimate = (input * positive(env[prefix+'INPUT_PER_MILLION']) +
        body.max_output_tokens * positive(env[prefix+'OUTPUT_PER_MILLION'])) / 1e6;
      if (estimate > remaining) throw Error('Agent run budget exceeded');
      remaining -= estimate;
    }
    return fetcher(useBackup ? 'https://openrouter.ai/api/v1/responses' : 'https://api.openai.com/v1/responses',{
      ...options, redirect:'error', body:payload,
      headers:{...options.headers, Authorization:'Bearer ' + (useBackup ? env.OPENROUTER_API_KEY : key)},
    });
  }
  return async context => {
    const next = openAINext({key,model,instructions,fetcher:async (_, options) => {
      const response = await send(options,alternate);
      if (!alternate && backup && context.history.length === 1 && [429,502,503,504].includes(response.status)) {
        await response.body?.cancel();
        options.signal.throwIfAborted();
        alternate = true;
        return send(options,true);
      }
      return response;
    }});
    const result = await next(context);
    if (alternate && result.type === 'final') result.content = safeReplyText(result.content,env.OPENROUTER_API_KEY) + '\n\nProvider · OpenRouter (' + backup + ')';
    return result;
  };
}
