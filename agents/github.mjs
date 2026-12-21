// Fixed, credential-free GitHub endpoints. Never accept links, paths, or refs from the model.
const repoPattern = /^[a-z\d](?:[a-z\d-]{0,38})\/[a-z\d_.-]{1,100}$/i;
const limit = 100_000;
const readmeBytes = 45_000;

function normalized(value) {
  if (typeof value !== 'string' || !repoPattern.test(value) || /\/\.{1,2}$/.test(value)) return null;
  return value.toLowerCase();
}

export function githubAllowlist(raw) {
  return typeof raw === 'string'
    ? [...new Set(raw.split(',').map((part) => normalized(part.trim())).filter(Boolean))].slice(0, 12)
    : [];
}

export function scopedRepo(value, allowlist) {
  const repo = normalized(value);
  return repo && allowlist.includes(repo) ? repo : null;
}

export async function githubJson(fetcher, path, signal, options = {}) {
  const timeout = AbortSignal.timeout(5000);
  const response = await fetcher('https://api.github.com' + path, {
    method: options.method || 'GET',
    redirect: 'error',
    credentials: 'omit',
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2026-03-10',
      'User-Agent': 'Veyra-agent',
      ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw Error('GitHub request failed');
  }
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body.cancel();
    throw Error('GitHub response too large');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let json = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) throw Error('GitHub response too large');
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function readText(fetcher, repo, signal, commit) {
  const data = await githubJson(fetcher, '/repos/' + repo + '/readme' + (commit ? '?ref=' + commit : ''), signal);
  if (
    data?.type !== 'file' || data.encoding !== 'base64' ||
    !Number.isInteger(data.size) || data.size < 0 || data.size > readmeBytes ||
    typeof data.content !== 'string'
  ) throw Error('Unexpected README response');
  const raw = atob(data.content);
  if (raw.length !== data.size) throw Error('Unexpected README size');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
  return { data, text };
}

export async function publicReadmeSnapshot(selection, allowlist, signal, fetcher = fetch, commit) {
  const repo = scopedRepo(selection, allowlist);
  if (!repo) return null;
  if (commit !== undefined && (typeof commit !== 'string' || commit.length !== 40 || !/^[a-f0-9]{40}$/.test(commit)))
    throw Error('Invalid commit reference');
  const { data, text } = await readText(fetcher, repo, signal, commit);
  if (
    typeof data.path !== 'string' || data.path.trim() !== data.path || !/^README(?:\.(?:md|markdown|rst|txt|adoc))?$/i.test(data.path) ||
    typeof data.sha !== 'string' || data.sha.length !== 40 || !/^[a-f0-9]{40}$/.test(data.sha)
  ) throw Error('Only a plain-text, root README is supported');
  return { repo, path: data.path, blobSha: data.sha, text, source: 'https://github.com/' + repo + '#readme' };
}

function noArguments(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length)
    throw Error('This tool takes no arguments');
  return {};
}

const shorten = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
export function githubTools(selection, allowlist, fetcher = fetch) {
  const repo = scopedRepo(selection, allowlist);
  if (!repo) return [];
  const endpoint = '/repos/' + repo;
  const source = 'https://github.com/' + repo;
  const safeTool = (name, description, perform) => ({
    name,
    description,
    effect: 'read',
    schema: { type: 'object', properties: {}, additionalProperties: false },
    validate: noArguments,
    async execute(_args, { signal } = {}) {
      try {
        return await perform(signal);
      } catch {
        signal?.throwIfAborted();
        return { error: 'GitHub data is unavailable, rate limited, or too large.', source };
      }
    },
  });
  return [
    safeTool('github_repo', 'Read metadata for the user-selected public GitHub repository.', async (signal) => {
      const data = await githubJson(fetcher, endpoint, signal);
      if (data?.private !== false || data.visibility !== 'public' || normalized(data.full_name) !== repo)
        throw Error('Unexpected repository');
      return {
        source,
        untrustedRepositoryData: {
          name: repo,
          description: shorten(data.description, 800),
          defaultBranch: shorten(data.default_branch, 120),
          archived: data.archived === true,
        },
      };
    }),
    safeTool('github_readme', 'Read a short README excerpt from the user-selected public GitHub repository.', async (signal) => {
      // No authorization header is sent; a private repository is not accessible.
      const { text: body } = await readText(fetcher, repo, signal);
      return {
        source: source + '#readme',
        excerptTruncated: body.length > 4800,
        untrustedReadmeText: body.slice(0, 4800),
      };
    }),
  ];
}
