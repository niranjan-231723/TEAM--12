const base = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? '/api' : 'http://127.0.0.1:5000/api')
).replace(/\/$/, '');
const part = encodeURIComponent;
async function request(path, options = {}) {
  let response;
  try { response = await fetch(base + path, { ...options, headers: {'Content-Type':'application/json', ...options.headers} }); }
  catch { throw new Error('Cannot reach the backend. Check that it is running on port 5000.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
  if (data === null) throw new Error('Unexpected backend response.');
  return data;
}
const repoPath = (r) => `${part(r.owner)}/${part(r.repo)}`;
const post = (body, headers) => ({method:'POST',body:JSON.stringify(body),headers});
export const api = {
 health: () => request('/health'),
 register: (url) => request('/repositories',post({url})),
 issues: (r) => request(`/issues/${repoPath(r)}`),
 prs: (r) => request(`/pull-requests/${repoPath(r)}`),
 issuePRs: (r,n) => request(`/issues/${repoPath(r)}/${n}/pull-requests`),
 compare: (r,n) => request(`/comparisons/${repoPath(r)}/${n}`,post({})),
 history: (r) => request(`/comparisons/${repoPath(r)}`),
 action: (r,n,action,key,sha) => request(`/pull-requests/${repoPath(r)}/${n}/${action}`,post({confirm:true,...(sha ? {sha} : {})},{'X-Action-Key':key}))
};
