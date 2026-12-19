export const dynamic = 'force-dynamic';
const endpoints = [
  ['OpenAI', 'https://status.openai.com/api/v2/status.json'],
  ['Claude', 'https://status.claude.com/api/v2/status.json'],
  ['DeepSeek', 'https://status.deepseek.com/api/v2/status.json'],
  ['Groq', 'https://groqstatus.com/api/v2/status.json'],
  ['OpenRouter', 'https://openrouter.ai/api/v1/models'],
  ['Gemini', 'https://generativelanguage.googleapis.com/v1beta/models'],
  ['Mistral', 'https://api.mistral.ai/v1/models'],
  ['Hugging Face', 'https://huggingface.co/api/models?limit=1'],
  ['GitHub', 'https://www.githubstatus.com/api/v2/status.json'],
];
export async function GET() {
  const services = await Promise.all(
    endpoints.map(async ([name, url]) => {
      let state = 'Unknown',
        detail = 'Check unavailable';
      try {
        const r = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(5500),
          redirect: 'error',
        });
        if (r.status >= 500) {
          state = 'Offline';
          detail = 'HTTP ' + r.status;
        } else if (r.status === 401 || r.status === 403) {
          state = 'Reachable';
          detail = 'Authentication required';
        } else if (r.status === 429) {
          state = 'Limited';
          detail = 'Rate limited';
        } else if (r.ok) {
          const d: any = await r.json();
          if (d.status?.indicator) {
            state =
              (
                {
                  none: 'Online',
                  minor: 'Degraded',
                  major: 'Disruption',
                  critical: 'Outage',
                  maintenance: 'Maintenance',
                } as Record<string, string>
              )[d.status.indicator] || 'Unknown';
            detail = d.status.description;
          } else if (Array.isArray(d) || Array.isArray(d.data) || Array.isArray(d.models)) {
            state = 'Online';
            detail = 'Catalog responding';
          }
        }
      } catch {}
      return { name, url, state, detail };
    }),
  );
  return Response.json(
    { services, checked: Date.now() },
    { headers: { 'Cache-Control': 'public, max-age=60' } },
  );
}
