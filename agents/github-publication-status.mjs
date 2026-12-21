import { githubJson, scopedRepo } from './github.mjs';
import { publishBranch } from './github-publish.mjs';

export function publicationView(row, activeRepo) {
  const repo = scopedRepo(row.repo, [row.repo]);
  let branch;
  try { branch = publishBranch(row.id); } catch { return null; }
  if (!repo || branch !== row.branch) return null;
  const url = 'https://github.com/' + repo;
  const number = Number.isSafeInteger(row.pr_number) && row.pr_number > 0 ? row.pr_number : null;
  return {
    id: row.id, repo, branch, created: row.created, number,
    status: number ? (row.recovered ? 'matched' : 'created') : 'unconfirmed',
    url: number ? url + '/pull/' + number : url + '/tree/' + branch,
    canCheck: !number && !!row.head_sha && !!row.base_ref && repo === activeRepo,
  };
}

export async function findRecordedPull({ config, row, signal, fetcher = fetch }) {
  const entry = publicationView(row, config.repo);
  if (!entry?.canCheck || typeof row.head_sha !== 'string' || row.head_sha.length !== 40 ||
      !/^[a-f0-9]{40}$/.test(row.head_sha) || typeof row.base_ref !== 'string' || row.base_ref.length > 200)
    throw Error('No checkable GitHub attempt');
  // GitHub reads only: the request never calls create ref, commit, PR, or merge.
  const headOwner = config.repo.split('/')[0];
  const query = new URLSearchParams({ state: 'all', head: headOwner + ':' + entry.branch, per_page: '3' });
  const pulls = await githubJson(fetcher, '/repos/' + config.repo + '/pulls?' + query, signal, {
    token: config.token, method: 'GET',
  });
  if (!Array.isArray(pulls) || pulls.length > 3) throw Error('Unrecognized GitHub result');
  const matched = pulls.filter((pull) =>
    Number.isSafeInteger(pull?.number) && pull.number > 0 &&
    ['open', 'closed'].includes(pull.state) &&
    pull.head?.ref === entry.branch && pull.head?.sha === row.head_sha &&
    scopedRepo(pull.head?.repo?.full_name, [config.repo]) === config.repo &&
    pull.base?.ref === row.base_ref &&
    scopedRepo(pull.base?.repo?.full_name, [config.repo]) === config.repo,
  );
  return matched.length === 1 ? matched[0].number : null;
}
