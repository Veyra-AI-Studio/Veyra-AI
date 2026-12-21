import test from 'node:test';
import assert from 'node:assert/strict';
import { findRecordedPull, publicationView } from './github-publication-status.mjs';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const repo = 'example/docs';
const branch = 'veyra/readme-' + id;
const row = { id, repo, branch, created: 1, pr_number: null, head_sha: 'b'.repeat(40), base_ref: 'main' };
const config = { repo, token: 'mock-only' };
const intended = { number: 3, state: 'open', head: { sha: row.head_sha, ref: branch, repo: { full_name: repo } },
  base: { ref: 'main', repo: { full_name: repo } } };

function mock(values) {
  return async (address, options) => {
    const url = new URL(address);
    assert.equal(url.origin, 'https://api.github.com');
    assert.equal(url.pathname, '/repos/example/docs/pulls');
    assert.equal(url.searchParams.get('state'), 'all');
    assert.equal(url.searchParams.get('head'), 'example:' + branch);
    assert.equal(options.method, 'GET');
    assert.equal(options.body, undefined);
    assert.equal(options.redirect, 'error');
    return Response.json(values);
  };
}

test('activity shows only a safe link, status, and publication metadata', () => {
  const view = publicationView(row, repo);
  assert.deepEqual(view, { id, repo, branch, created: 1, number: null, status: 'unconfirmed',
    url: 'https://github.com/example/docs/tree/' + branch, canCheck: true });
  assert.equal(publicationView({ ...row, branch: '../main' }, repo), null);
  assert.equal(publicationView({ ...row, head_sha: null }, repo).canCheck, false);
  assert.equal(publicationView(row, 'someone/else').canCheck, false);
  assert.equal(publicationView({ ...row, pr_number: 3, recovered: 1 }, repo).status, 'matched');
  assert.equal(publicationView({ ...row, pr_number: 3 }, repo).status, 'created');
});

test('recovery reads GitHub for one exact branch, commit and repository; never writes', async () => {
  assert.equal(await findRecordedPull({ config, row, fetcher: mock([intended]) }), 3);
  assert.equal(await findRecordedPull({ config, row, fetcher: mock([
    { ...intended, head: { ...intended.head, sha: 'f'.repeat(40) } },
    { ...intended, head: { ...intended.head, repo: { full_name: 'other/docs' } } },
    { ...intended, base: { ...intended.base, ref: 'something-else' } },
  ]) }), null);
  assert.equal(await findRecordedPull({ config, row, fetcher: mock([intended, intended]) }), null);
  await assert.rejects(() => findRecordedPull({ config, row: { ...row, head_sha: null }, fetcher: mock([]) }), /checkable/);
});
