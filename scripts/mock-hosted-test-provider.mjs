// Strict test fixture; no outgoing provider/network requests are permitted.
globalThis.fetch = async (destination, options) => {
  const payload=JSON.parse(options.body);
  if (options.redirect !== 'error' || payload.stream !== false) throw Error('Unexpected transport');
  if(destination==='https://api.groq.com/openai/v1/chat/completions'){
    if(options.headers.Authorization!=='Bearer synthetic-test-groq-key' || !['mock-chat-model','mock-code-model'].includes(payload.model) || payload.max_completion_tokens!==512) throw Error('Unexpected Groq model or budget');
  } else if(destination==='https://integrate.api.nvidia.com/v1/chat/completions'){
    if(options.headers.Authorization!=='Bearer synthetic-test-nvidia-key' || payload.model!=='vendor/mock-nim' || payload.max_tokens!==512) throw Error('Unexpected NVIDIA model or budget');
  } else throw Error('Unexpected network call');
  return Response.json({choices:[{message:{content:'Mock hosted reply.'}}]});
};
