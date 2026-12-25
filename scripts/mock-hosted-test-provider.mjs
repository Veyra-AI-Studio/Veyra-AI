// Strict test fixture; no outgoing provider/network requests are permitted.
globalThis.fetch = async (destination, options) => {
  if (destination !== 'https://api.groq.com/openai/v1/chat/completions') throw Error('Unexpected network call');
  if (options.headers.Authorization !== 'Bearer synthetic-test-groq-key' || options.redirect !== 'error') throw Error('Unexpected transport');
  const payload=JSON.parse(options.body);
  if(payload.model!=='mock-chat-model'||payload.max_completion_tokens!==512||payload.stream!==false) throw Error('Unexpected model or token budget');
  return Response.json({choices:[{message:{content:'Mock hosted reply.'}}]});
};
