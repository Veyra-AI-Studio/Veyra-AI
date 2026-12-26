// A compatibility directory, not a catalog of installed third-party apps.
// All entries lead to public provider documentation; examples are locally generated metadata.
export const pluginCatalog = Object.freeze([
  {id:'chatgpt',provider:'ChatGPT',mark:'C',format:'mcp',category:'MCP plugins',description:'Review tool definitions from a compatible MCP server.',docs:'https://developers.openai.com/plugins/build/mcp-server'},
  {id:'openai',provider:'OpenAI',mark:'O',format:'openai',category:'API functions',description:'Import Responses or Chat Completions custom functions.',docs:'https://developers.openai.com/api/docs/guides/function-calling'},
  {id:'anthropic',provider:'Claude',mark:'A',format:'anthropic',category:'API functions',description:'Import custom Claude tools with input_schema.',docs:'https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview'},
  {id:'gemini',provider:'Google Gemini',mark:'G',format:'gemini',category:'API functions',description:'Import Gemini function declarations and parameter schemas.',docs:'https://aistudio.google.com/docs/function-calling'},
  {id:'openrouter',provider:'OpenRouter',mark:'R',format:'openai',category:'Compatible functions',description:'Reuse OpenAI-style function definitions across supported models.',docs:'https://openrouter.ai/blog/tutorials/tool-calling/'},
  {id:'groq',provider:'Groq',mark:'G',format:'openai',category:'Compatible functions',description:'Review OpenAI-style local tool definitions.',docs:'https://console.groq.com/docs/tool-use/overview'},
  {id:'mistral',provider:'Mistral',mark:'M',format:'openai',category:'Compatible functions',description:'Import compatible custom function definitions.',docs:'https://docs.mistral.ai/inference/conversations/function-calling'},
  {id:'gpt-actions',provider:'Legacy GPT Actions',mark:'{}',format:'openapi',category:'OpenAPI',description:'Review exported inline OpenAPI JSON from a legacy action.',docs:'https://developers.openai.com/api/docs/actions/introduction'},
]);
