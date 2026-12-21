import assert from 'node:assert/strict';
import test from 'node:test';
import { githubAllowlist, githubTools, scopedRepo } from './github.mjs';

const allow = githubAllowlist(' Example/Docs, example/docs, evil.test/x/y, /lead/path, example/.. ');
const checked = (path, result, signal) => async (url, options) => {
  assert.equal(url, 'https://api.github.com/repos/example/docs' + path);
  assert.equal(options.method, 'GET');
  assert.equal(options.redirect, 'error');
  assert.equal(options.credentials, 'omit');
  assert.equal(new Headers(options.headers).has('Authorization'), false);
  assert.ok(options.signal instanceof AbortSignal);
  if (signal) assert.equal(options.signal.aborted, signal.aborted);
  return result;
};

test('scope is fixed by a valid user selection and administrator allowlist', () => {
  assert.deepEqual(allow, ['example/docs']);
  assert.equal(scopedRepo('Example/Docs', allow), 'example/docs');
  for (const repo of [undefined, 'example/other', 'example/docs?x=1', 'example/docs/..', 'https://example/docs']) {
    assert.equal(scopedRepo(repo, allow), null);
    assert.deepEqual(githubTools(repo, allow), []);
  }
  assert.deepEqual(githubTools('example/docs', githubAllowlist()), []);
});

test('only fixed GET operations exist; metadata confirms the public repository', async () => {
  const body = { full_name: 'Example/Docs', private: false, visibility: 'public', default_branch: 'main', description: 'Example' };
  const [meta] = githubTools('Example/Docs', allow, checked('', Response.json(body)));
  assert.equal(meta.effect, 'read');
  assert.throws(() => meta.validate({ repo: 'another/repo' }));
  assert.deepEqual(meta.validate({}), {});
  assert.equal((await meta.execute({})).untrustedRepositoryData.defaultBranch, 'main');

  const [unexpected] = githubTools('example/docs', allow, checked('', Response.json({ ...body, private: true })));
  assert.equal((await unexpected.execute({})).untrustedRepositoryData, undefined);
});

test('README is bounded untrusted text; linked URLs and redirects are never followed', async () => {
  const text = 'Public help text. See https://unrelated.example/path. ' + 'x'.repeat(4900);
  const bytes = Buffer.from(text);
  const [, readme] = githubTools('example/docs', allow, checked('/readme', Response.json({
    type: 'file', encoding: 'base64', size: bytes.length, content: bytes.toString('base64'),
    download_url: 'https://unrelated.example/path',
  })));
  const data = await readme.execute({});
  assert.equal(data.source, 'https://github.com/example/docs#readme');
  assert.equal(data.untrustedReadmeText.length, 4800);
  assert.equal(data.excerptTruncated, true);

  const [, redirected] = githubTools('example/docs', allow, checked('/readme', new Response(null, {
    status: 302, headers: { Location: 'https://unrelated.example/path' },
  })));
  assert.ok((await redirected.execute({})).error);

  const [, huge] = githubTools('example/docs', allow, checked('/readme', new Response('x'.repeat(100_001))));
  assert.ok((await huge.execute({})).error);
});

test('cancelling the run propagates to the tool rather than yielding a success', async () => {
  const controller = new AbortController();
  controller.abort();
  const [repo] = githubTools('example/docs', allow, async (_url, options) => options.signal.throwIfAborted());
  await assert.rejects(() => repo.execute({}, { signal: controller.signal }), { name: 'AbortError' });
});
