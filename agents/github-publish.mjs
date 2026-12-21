import { runReadmeTests } from './run-readme-tests.mjs';
import { githubAllowlist, githubJson, publicReadmeSnapshot, scopedRepo } from './github.mjs';
import { readmePatch, replayReadmePatch } from './readme-patch.mjs';

const shaOk = (value) => typeof value === 'string' && value.length === 40 && /^[a-f0-9]{40}$/.test(value);
const idOk = (value) => typeof value === 'string' && value.length === 36 &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);

export function publishConfig(env) {
  const repos = githubAllowlist(env.VEYRA_GITHUB_READ_REPOS);
  const repo = scopedRepo(env.VEYRA_GITHUB_PUBLISH_REPO, repos);
  const token = env.VEYRA_GITHUB_PUBLISH_TOKEN;
  // Deliberately reject classic, broadly scoped personal access tokens.
  return repo && typeof token === 'string' && token.trim() === token && /^github_pat_[A-Za-z0-9_]{20,255}$/.test(token)
    ? { repo, token }
    : null;
}

export function publishBranch(id) {
  if (!idOk(id)) throw Error('Invalid approval identifier');
  return 'veyra/readme-' + id;
}

export class PublishError extends Error {
  constructor(message, status, branch) {
    super(message);
    this.status = status;
    this.branch = branch;
  }
}

export async function openApprovedReadmeDraft({ config, approval, reserve, rememberCommit = () => {}, fetcher = fetch, signal }) {
  const { repo, token } = config;
  const branch = publishBranch(approval.id);
  if (repo !== approval.repo || approval.approve !== true)
    throw new PublishError('Approve the patch for the configured repository.', 403);
  if (!shaOk(approval.blobSha)) throw new PublishError('Preview the current README first.', 400);
  const endpoint = '/repos/' + repo;
  const origin = 'https://github.com/' + repo;
  const call = (path, method, body, nextSignal) => githubJson(fetcher, endpoint + path, nextSignal, { token, method, body });
  // Validate before making any write. The full draft and patch are not persisted.
  let base, commit, current;
  try {
    const info = await call('', 'GET', undefined, signal);
    if (scopedRepo(info?.full_name, [repo]) !== repo || info.private !== false ||
        info.visibility !== 'public' || info.archived !== false || info.disabled === true)
      throw Error('Unexpected destination');
    base = info.default_branch;
    if (typeof base !== 'string' || !base || base.length > 200 || !/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(base) || base.split('/').some((part) => part === '.' || part === '..'))
      throw Error('Invalid default branch');
    const refPath = '/git/ref/heads/' + base.split('/').map(encodeURIComponent).join('/');
    const head = async () => {
      const ref = await call(refPath, 'GET', undefined, signal);
      if (ref.ref !== 'refs/heads/' + base || ref.object?.type !== 'commit' || !shaOk(ref.object.sha))
        throw Error('No source commit');
      return ref.object.sha;
    };
    commit = await head();
    current = await publicReadmeSnapshot(repo, [repo], signal, fetcher, commit);
    if ((await head()) !== commit)
      throw new PublishError('The target branch moved during approval. Check the README again.', 409);
  } catch (error) {
    if (error instanceof PublishError) throw error;
    throw new PublishError('Could not verify the configured public repository and its README.', 502);
  }
  if (current.path !== approval.path || current.blobSha !== approval.blobSha)
    throw new PublishError('The README changed on GitHub. Check and review a new preview.', 409);
  let content;
  try {
    const exact = readmePatch(current.path, current.text, approval.draft);
    if (!exact.patch || exact.patch !== approval.patch) throw Error('Review mismatch');
    content = replayReadmePatch(current.path, current.text, exact.patch);
  } catch {
    throw new PublishError('The approved patch did not match the reviewed changes.', 422);
  }
  let passed;
  try {
    passed = await runReadmeTests({
      path: current.path, text: current.text, draft: approval.draft, patch: approval.patch,
    }, signal);
  } catch {
    signal?.throwIfAborted();
    throw new PublishError('Could not run isolated README checks. Nothing was published.', 503);
  }
  if (!passed) throw new PublishError('README checks failed. Review the draft before publishing.', 422);
  signal?.throwIfAborted();
  await reserve(branch);
  // Complete the bounded write sequence once approved, even if the browser closes.
  // Never retry an uncertain external write. The branch name lets the owner inspect it.
  const writes = AbortSignal.timeout(20_000);
  try {
    const created = await call('/git/refs', 'POST', { ref: 'refs/heads/' + branch, sha: commit }, writes);
    if (created.ref !== 'refs/heads/' + branch || created.object?.sha !== commit) throw Error('Unexpected branch response');
    const utf8 = new TextEncoder().encode(content);
    const base64 = btoa(Array.from(utf8, (byte) => String.fromCharCode(byte)).join(''));
    const saved = await call('/contents/' + encodeURIComponent(current.path), 'PUT', {
      message: 'Update README with reviewed Veyra patch',
      content: base64, sha: current.blobSha, branch,
    }, writes);
    if (saved.content?.path !== current.path || !shaOk(saved.commit?.sha)) throw Error('Unexpected README commit response');
    await rememberCommit(saved.commit.sha, base);
    const opened = await call('/pulls', 'POST', {
      title: 'Update README',
      body: 'README change explicitly reviewed and approved in Veyra. This draft does not merge or deploy any changes.',
      head: branch, base, draft: true,
    }, writes);
    if (!Number.isSafeInteger(opened.number) || opened.number < 1 || opened.draft !== true ||
        opened.head?.ref !== branch || opened.head?.sha !== saved.commit.sha ||
        opened.base?.ref !== base || scopedRepo(opened.base?.repo?.full_name, [repo]) !== repo)
      throw Error('Unexpected draft response');
    return { number: opened.number, branch, url: origin + '/pull/' + opened.number };
  } catch {
    throw new PublishError('GitHub did not confirm the draft PR. Inspect this branch on GitHub before trying again.', 502, branch);
  }
}
