import test from 'node:test';
import assert from 'node:assert/strict';
import { openApprovedReadmeDraft, publishBranch, publishConfig } from './github-publish.mjs';
import { readmePatch } from './readme-patch.mjs';

const repo = 'example/docs';
const token = 'github_pat_' + 'a'.repeat(40); // Mock-only; never used over a real network.
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const blobSha = '1'.repeat(40), commit = '2'.repeat(40), changed = '3'.repeat(40);
const branch = publishBranch(id);
const before = '# Example\n\nOriginal café.\r\n'.replaceAll('\r\n','\n');
const draft = '# Example\n\nReviewed café.\n';
const { patch } = readmePatch('README.md', before, draft);
const initial = { repo, id, blobSha, path: 'README.md', draft, patch, approve: true };
const config = { repo, token };

function mock({ stale = false, changedHead = false, unknown = false } = {}) {
  const calls = [];
  let heads = 0;
  let reserved = false;
  const fetcher = async (url, options) => {
    assert.ok(url.startsWith('https://api.github.com/repos/example/docs'));
    assert.equal(options.redirect, 'error');
    const path = url.slice(('https://api.github.com/repos/' + repo).length);
    calls.push([options.method, path]);
    const headers = new Headers(options.headers);
    if (path.startsWith('/readme?')) {
      assert.equal(options.method, 'GET');
      assert.equal(path, '/readme?ref=' + commit);
      assert.equal(headers.has('authorization'), false);
      const bytes = Buffer.from(before);
      return Response.json({ type: 'file', path: 'README.md', sha: stale ? '4'.repeat(40) : blobSha,
        encoding: 'base64', size: bytes.length, content: bytes.toString('base64') });
    }
    assert.equal(headers.get('authorization'), 'Bearer ' + token);
    if (!path) {
      assert.equal(options.method, 'GET');
      return Response.json({ full_name: repo, private: false, visibility: 'public', archived: false, default_branch: 'main' });
    }
    if (path === '/git/ref/heads/main') {
      assert.equal(options.method, 'GET');
      heads++;
      return Response.json({ ref: 'refs/heads/main', object: { type: 'commit', sha: changedHead && heads > 1 ? changed : commit } });
    }
    assert.equal(reserved, true, 'approval must be reserved before writing');
    const data = JSON.parse(options.body);
    if (path === '/git/refs') {
      assert.equal(options.method, 'POST');
      assert.deepEqual(data, { ref: 'refs/heads/' + branch, sha: commit });
      return Response.json({ ref: data.ref, object: { sha: commit } });
    }
    if (path === '/contents/README.md') {
      assert.equal(options.method, 'PUT');
      assert.equal(data.branch, branch);
      assert.equal(data.sha, blobSha);
      assert.equal(Buffer.from(data.content, 'base64').toString('utf8'), draft);
      return Response.json({ content: { path: 'README.md' }, commit: { sha: changed } });
    }
    assert.equal(path, '/pulls');
    assert.equal(options.method, 'POST');
    assert.equal(data.draft, true);
    assert.equal(data.head, branch);
    assert.equal(data.base, 'main');
    if (unknown) throw Error('simulated time out');
    return Response.json({ number: 34, draft: true, head: { ref: branch, sha: changed },
      base: { ref: 'main', repo: { full_name: repo } } });
  };
  return { fetcher, calls, async reserve(value) {
    assert.equal(value, branch);
    assert.equal(reserved, false);
    reserved = true;
  } };
}

test('publishing is off by default and requires a fine-grained token and scoped repo', () => {
  assert.equal(publishConfig({}), null);
  assert.equal(publishConfig({ VEYRA_GITHUB_READ_REPOS: repo, VEYRA_GITHUB_PUBLISH_REPO: repo, VEYRA_GITHUB_PUBLISH_TOKEN: 'ghp_classic' }), null);
  assert.deepEqual(publishConfig({ VEYRA_GITHUB_READ_REPOS: repo, VEYRA_GITHUB_PUBLISH_REPO: 'Example/Docs', VEYRA_GITHUB_PUBLISH_TOKEN: token }), config);
});

test('one confirmed README is written to a new branch and returned as a verified draft only', async () => {
  const io = mock();
  const result = await openApprovedReadmeDraft({ config, approval: initial, ...io });
  assert.deepEqual(result, { number: 34, branch, url: 'https://github.com/example/docs/pull/34' });
  assert.deepEqual(io.calls.filter(([method]) => method !== 'GET'),
    [['POST','/git/refs'],['PUT','/contents/README.md'],['POST','/pulls']]);
});

test('unapproved, wrong repo, moved target, changed source, mismatched patch or consumed approvals do not write', async () => {
  for (const [options, approval, status] of [
    [{}, { ...initial, approve: false }, 403],
    [{}, { ...initial, repo: 'elsewhere/repo' }, 403],
    [{ stale: true }, initial, 409],
    [{ changedHead: true }, initial, 409],
    [{}, { ...initial, patch: patch + 'tampered' }, 422],
  ]) {
    const io = mock(options);
    await assert.rejects(() => openApprovedReadmeDraft({ config, approval, ...io }), { status });
    assert.equal(io.calls.some(([method]) => method !== 'GET'), false);
  }
  const io = mock();
  await assert.rejects(() => openApprovedReadmeDraft({ config, approval: initial, ...io,
    async reserve() { throw Error('already used'); } }), /already used/);
  assert.equal(io.calls.some(([method]) => method !== 'GET'), false);
});

test('uncertain writes name the branch and are never retried', async () => {
  const io = mock({ unknown: true });
  await assert.rejects(() => openApprovedReadmeDraft({ config, approval: initial, ...io }), { status: 502, branch });
  assert.equal(io.calls.filter(([, path]) => path === '/pulls').length, 1);
});

test('failed README tests prevent reservation and all external writes', async () => {
  for (const draft of ['   \n', '# Title\n<<<<<<< HEAD\nleft\n=======\nright\n>>>>>>> branch', 'broken \ud800']) {
    const io = mock();
    let reserved = false;
    const approval = { ...initial, draft, patch: readmePatch(initial.path, before, draft).patch };
    await assert.rejects(() => openApprovedReadmeDraft({
      config, approval, ...io, reserve() { reserved = true; },
    }), { status: 422, message: /README checks failed/ });
    assert.equal(reserved, false);
    assert.ok(io.calls.every(([method]) => method === 'GET'));
  }
});
