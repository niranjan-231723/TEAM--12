const base = 'https://api.github.com';
const cache = new Map();

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function cacheTtl() {
  const raw = process.env.GITHUB_CACHE_TTL_MS;
  if (raw === undefined) return 60_000;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expires <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return structuredClone(entry.value);
}

function cacheSet(key, value, ttl) {
  if (ttl <= 0) return;
  if (cache.size > 500) {
    const now = Date.now();
    for (const [cacheKey, entry] of cache) {
      if (entry.expires <= now) cache.delete(cacheKey);
    }
    if (cache.size > 500) cache.delete(cache.keys().next().value);
  }
  cache.set(key, { value: structuredClone(value), expires: Date.now() + ttl });
}

export function clearGithubCache() {
  cache.clear();
}

export function repoPath(owner, repo) {
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

export function invalidateRepoCache(owner, repo) {
  const prefix = repoPath(owner, repo);
  for (const key of cache.keys()) {
    if (key === prefix || key.startsWith(`${prefix}/`) || key.startsWith(`${prefix}?`)) {
      cache.delete(key);
    }
  }
}

export async function github(path, options = {}) {
  const {
    method = 'GET',
    headers: extraHeaders = {},
    body,
    cache: useCache = true,
    returnResponse: wantResponse = false
  } = options;

  const cacheable = useCache && method.toUpperCase() === 'GET';
  const ttl = cacheTtl();

  if (cacheable && ttl > 0) {
    const hit = cacheGet(path);
    if (hit !== undefined) return hit;
  }

  const maxRetries = Math.max(0, Number(process.env.GITHUB_MAX_RETRIES ?? 2));
  const baseDelay = Math.max(0, Number(process.env.GITHUB_RETRY_BASE_MS ?? 400));
  let response;
  let attempt = 0;

  for (;;) {
    try {
      response = await fetch(path.startsWith('http') ? path : base + path, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...extraHeaders
        },
        ...(body !== undefined ? { body } : {}),
        signal: AbortSignal.timeout(20_000)
      });
    } catch (error) {
      if (attempt < maxRetries) {
        attempt += 1;
        await sleep(baseDelay * 2 ** (attempt - 1));
        continue;
      }
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      throw Object.assign(
        new Error(timedOut ? 'GitHub request timed out' : 'GitHub request failed'),
        { status: timedOut ? 504 : 502 }
      );
    }

    if (response.ok) break;

    const retryAfterHeader = response.headers.get('retry-after');
    const retryAfterSeconds = Number(retryAfterHeader);
    const rateLimited =
      response.status === 429 ||
      (response.status === 403 &&
        (response.headers.get('x-ratelimit-remaining') === '0' || retryAfterHeader !== null));

    if (rateLimited) {
      const canRetry =
        Number.isFinite(retryAfterSeconds) &&
        retryAfterSeconds >= 0 &&
        retryAfterSeconds <= 5 &&
        attempt < maxRetries;

      if (canRetry) {
        attempt += 1;
        await sleep(Math.max(baseDelay * 2 ** (attempt - 1), retryAfterSeconds * 1000));
        continue;
      }

      const errorBody = await response.json().catch(() => ({}));
      const limitExhausted =
        response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0';
      throw Object.assign(
        new Error(
          limitExhausted
            ? errorBody.message || 'GitHub rate limit exceeded. Try again later or configure GITHUB_TOKEN.'
            : errorBody.message || 'GitHub request forbidden'
        ),
        { status: limitExhausted ? 429 : 403 }
      );
    }

    if (response.status >= 500 && attempt < maxRetries) {
      attempt += 1;
      await sleep(baseDelay * 2 ** (attempt - 1));
      continue;
    }

    break;
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const status =
      response.status >= 500 || response.status < 400
        ? 502
        : response.status;
    throw Object.assign(
      new Error(errorBody.message || 'GitHub request failed'),
      { status }
    );
  }

  if (response.status === 204) {
    if (wantResponse) return { data: null, response };
    return null;
  }

  const data = await response.json();
  if (cacheable && ttl > 0) cacheSet(path, data, ttl);
  if (wantResponse) return { data, response };
  return data;
}

export async function pages(path) {
  const out = [];
  const firstUrl = `${path}${path.includes('?') ? '&' : '?'}per_page=100`;
  const first = await github(firstUrl, { returnResponse: true });
  // Cache hits return the data directly; real responses return { data, response }.
  const firstData = Array.isArray(first) ? first : first.data;
  if (!Array.isArray(firstData)) {
    throw Object.assign(new Error('Unexpected GitHub response'), { status: 502 });
  }
  out.push(...firstData);
  let link = Array.isArray(first) ? null : first.response.headers.get('link');
  while (link) {
    const match = link.match(/<([^>]+)>;\s*rel="next"/);
    if (!match) break;
    const next = await github(match[1], { returnResponse: true });
    const nextData = Array.isArray(next) ? next : next.data;
    if (!Array.isArray(nextData)) break;
    out.push(...nextData);
    if (nextData.length < 100) break;
    link = Array.isArray(next) ? null : next.response.headers.get('link');
  }
  return out;
}

export const getRepo = (o, r) => github(repoPath(o, r));
export const getIssues = (o, r) => pages(`${repoPath(o, r)}/issues?state=open`);
export const getPRs = (o, r) => pages(`${repoPath(o, r)}/pulls?state=open`);
export const getPR = (o, r, n) => github(`${repoPath(o, r)}/pulls/${n}`);

export async function getPRReady(o, r, n) {
  let pr = await getPR(o, r, n);
  const retries = Math.max(0, Number(process.env.MERGEABLE_RETRIES ?? 2));
  const waitMs = Math.max(0, Number(process.env.MERGEABLE_RETRY_MS ?? 500));

  for (let attempt = 0; pr && pr.mergeable == null && attempt < retries; attempt++) {
    if (waitMs > 0) await sleep(waitMs * 2 ** attempt);
    pr = await github(`${repoPath(o, r)}/pulls/${n}`, { cache: false });
  }

  return pr;
}

export const getFiles = (o, r, n) => pages(`${repoPath(o, r)}/pulls/${n}/files`);

export async function getChecks(o, r, sha) {
  const basePath = `${repoPath(o, r)}/commits/${encodeURIComponent(sha)}/check-runs`;
  const first = await github(`${basePath}?per_page=100`, { returnResponse: true });
  const firstData = Array.isArray(first) ? first : first.data;
  if (!firstData || !Array.isArray(firstData.check_runs)) {
    return { check_runs: [] };
  }
  const runs = [...firstData.check_runs];
  let link = Array.isArray(first) ? null : first.response.headers.get('link');
  while (link) {
    const match = link.match(/<([^>]+)>;\s*rel="next"/);
    if (!match) break;
    const next = await github(match[1], { returnResponse: true });
    const nextData = Array.isArray(next) ? next : next.data;
    if (!nextData || !Array.isArray(nextData.check_runs)) break;
    runs.push(...nextData.check_runs);
    if (nextData.check_runs.length < 100) break;
    link = Array.isArray(next) ? null : next.response.headers.get('link');
  }
  return { ...(Array.isArray(first) ? {} : firstData), check_runs: runs };
}

export const getStatus = (o, r, sha) =>
  github(`${repoPath(o, r)}/commits/${encodeURIComponent(sha)}/status`);

export const closePR = (o, r, n) =>
  github(`${repoPath(o, r)}/pulls/${n}`, {
    method: 'PATCH',
    body: JSON.stringify({ state: 'closed' })
  });

export const mergePR = (o, r, n, sha) =>
  github(`${repoPath(o, r)}/pulls/${n}/merge`, {
    method: 'PUT',
    body: JSON.stringify({ sha, merge_method: 'merge' })
  });
