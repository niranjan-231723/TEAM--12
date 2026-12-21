const base = 'https://api.github.com';
export async function github(path, options = {}) {
  const response = await fetch(base + path, {
    ...options, headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
      ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw Object.assign(new Error(body.message || 'GitHub request failed'), { status: response.status >= 500 ? 502 : response.status });
  }
  return response.status === 204 ? null : response.json();
}
export function repoPath(owner, repo) { return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`; }
export async function pages(path) {
  const out = [];
  for (let page = 1; page <= 20; page++) {
    const batch = await github(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    if (!Array.isArray(batch)) throw Object.assign(new Error('Unexpected GitHub response'), { status: 502 });
    out.push(...batch); if (batch.length < 100) return out;
  }
  throw Object.assign(new Error('GitHub pagination limit exceeded'), { status: 422 });
}
export const getRepo = (o,r) => github(repoPath(o,r));
export const getIssues = (o,r) => pages(`${repoPath(o,r)}/issues?state=open`);
export const getPRs = (o,r) => pages(`${repoPath(o,r)}/pulls?state=open`);
export const getPR = (o,r,n) => github(`${repoPath(o,r)}/pulls/${n}`);
export const getFiles = (o,r,n) => pages(`${repoPath(o,r)}/pulls/${n}/files`);
export const getChecks = (o,r,sha) => github(`${repoPath(o,r)}/commits/${encodeURIComponent(sha)}/check-runs?per_page=100`);
export const getStatus = (o,r,sha) => github(`${repoPath(o,r)}/commits/${encodeURIComponent(sha)}/status`);
export const closePR = (o,r,n) => github(`${repoPath(o,r)}/pulls/${n}`, { method:'PATCH', body:JSON.stringify({state:'closed'}) });
export const mergePR = (o,r,n,sha) => github(`${repoPath(o,r)}/pulls/${n}/merge`, { method:'PUT', body:JSON.stringify({sha, merge_method:'merge'}) });
