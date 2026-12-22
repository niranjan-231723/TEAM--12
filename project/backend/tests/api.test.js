import test, { before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

process.env.ACTION_KEY = 'test-secret';
process.env.GITHUB_CACHE_TTL_MS = '0';
process.env.GITHUB_RETRY_BASE_MS = '0';
process.env.GITHUB_MAX_RETRIES = '0';
process.env.MERGEABLE_RETRY_MS = '0';
process.env.MERGEABLE_RETRIES = '1';
process.env.RATE_LIMIT_MAX = '1000';

const { default: app } = await import('../src/app.js');
const { default: Comparison } = await import('../src/models/Comparison.js');
const { clearGithubCache } = await import('../src/services/githubService.js');

const realFetch = globalThis.fetch.bind(globalThis);

let server;
let baseUrl;
let githubHandler;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.startsWith('https://api.github.com')) {
      if (!githubHandler) throw new Error(`Unexpected GitHub request: ${url}`);
      return githubHandler(url, init);
    }
    return realFetch(input, init);
  };
});

after(() => {
  globalThis.fetch = realFetch;
  server.close();
});

beforeEach(() => {
  githubHandler = null;
  clearGithubCache();
  process.env.GITHUB_CACHE_TTL_MS = '0';
});

afterEach(() => {
  mock.restoreAll();
});

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!('Content-Type' in headers) && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await realFetch(baseUrl + path, { ...options, headers });
  const body = await response.json().catch(() => null);
  return { status: response.status, body, headers: response.headers };
}

function prDetail(number, overrides = {}) {
  return {
    number,
    title: `PR ${number}`,
    body: 'Fixes #3',
    state: 'open',
    draft: false,
    mergeable: true,
    html_url: `https://github.com/acme/demo/pull/${number}`,
    user: { login: `user${number}` },
    head: { sha: `sha-${number}` },
    ...overrides
  };
}

test('health endpoint responds and sets security headers', async () => {
  const { status, body, headers } = await api('/api/health');
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'ok' });
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('x-powered-by'), null);
});

test('returns 400 for malformed JSON bodies', async () => {
  const response = await realFetch(baseUrl + '/api/repositories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"url":'
  });
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error, 'Invalid JSON body');
});

test('rejects invalid route parameters with 400', async () => {
  const badOwner = await api('/api/issues/bad%20owner/demo');
  assert.equal(badOwner.status, 400);
  assert.equal(badOwner.body.error, 'Invalid owner');

  const badNumber = await api('/api/issues/acme/demo/0/pull-requests');
  assert.equal(badNumber.status, 400);
  assert.equal(badNumber.body.error, 'Invalid number');

  const tooLong = await api(`/api/issues/${'a'.repeat(101)}/demo`);
  assert.equal(tooLong.status, 400);
});

test('repository registration validates the URL and normalizes repo metadata', async () => {
  const invalid = await api('/api/repositories', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://example.com/acme/demo' })
  });
  assert.equal(invalid.status, 400);

  githubHandler = async url => {
    assert.match(url, /\/repos\/acme\/demo$/);
    return json({
      full_name: 'acme/demo',
      html_url: 'https://github.com/acme/demo',
      default_branch: 'main'
    });
  };

  const valid = await api('/api/repositories', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://github.com/acme/demo.git' })
  });

  assert.equal(valid.status, 200);
  assert.deepEqual(valid.body, {
    owner: 'acme',
    repo: 'demo',
    fullName: 'acme/demo',
    url: 'https://github.com/acme/demo',
    defaultBranch: 'main'
  });
});

test('issues endpoint filters out pull requests', async () => {
  githubHandler = async url => {
    assert.match(url, /\/repos\/acme\/demo\/issues\?state=open/);
    return json([
      { number: 1, title: 'Real issue' },
      { number: 2, title: 'A PR', pull_request: {} },
      { number: 3, title: 'Another issue' }
    ]);
  };

  const { status, body } = await api('/api/issues/acme/demo');
  assert.equal(status, 200);
  assert.deepEqual(body.map(item => item.number), [1, 3]);
});

test('compares, ranks, stores and returns one recommended solution', async () => {
  const saved = [];

  mock.method(Comparison, 'create', async doc => {
    saved.push(doc);
    return { _id: 'cmp-1', ...doc };
  });

  githubHandler = async (url, init = {}) => {
    const parsed = new URL(url);
    const path = parsed.pathname;
    const method = init.method || 'GET';

    if (method === 'GET' && path === '/repos/acme/demo/pulls') {
      return json([
        { number: 11, title: 'Small fix', body: 'Fixes #3', state: 'open' },
        { number: 12, title: 'Tested fix', body: 'Closes #3', state: 'open' }
      ]);
    }
    if (method === 'GET' && path === '/repos/acme/demo/pulls/11') {
      return json(prDetail(11));
    }
    if (method === 'GET' && path === '/repos/acme/demo/pulls/12') {
      return json(prDetail(12));
    }
    if (method === 'GET' && path === '/repos/acme/demo/pulls/11/files') {
      return json([
        { filename: 'src/a.js', status: 'modified', additions: 10, deletions: 2 }
      ]);
    }
    if (method === 'GET' && path === '/repos/acme/demo/pulls/12/files') {
      return json([
        {
          filename: 'tests/a.test.js',
          status: 'added',
          additions: 20,
          deletions: 0,
          patch: '+if (x) { assert(x); }\n+if (x) { assert(x); }'
        }
      ]);
    }
    if (method === 'GET' && path === '/repos/acme/demo/commits/sha-11/check-runs') {
      return json({ total_count: 0, check_runs: [] });
    }
    if (method === 'GET' && path === '/repos/acme/demo/commits/sha-12/check-runs') {
      return json({
        total_count: 1,
        check_runs: [{ status: 'completed', conclusion: 'success' }]
      });
    }
    if (method === 'GET' && path.startsWith('/repos/acme/demo/commits/') && path.endsWith('/status')) {
      return json({ statuses: [] });
    }
    throw new Error(`Unhandled GitHub request: ${method} ${path}`);
  };

  const { status, body } = await api('/api/comparisons/acme/demo/3', {
    method: 'POST',
    body: '{}'
  });

  assert.equal(status, 200);
  assert.equal(body.id, 'cmp-1');
  assert.equal(body.recommended, 12);
  assert.match(body.recommendationReason, /PR #12 has the highest eligible score/);
  assert.equal(body.results.length, 2);
  assert.equal(body.results[0].number, 12);
  assert.equal(body.results[0].selected, true);
  assert.equal(body.results[0].eligible, true);
  assert.equal(body.results[0].score, 96);
  assert.equal(body.results[1].number, 11);
  assert.equal(body.results[1].selected, false);
  assert.equal(body.results[1].eligible, false);
  assert.equal('patch' in body.results[0].files[0], false);

  assert.equal(saved.length, 1);
  assert.equal(saved[0].recommended, 12);
  assert.match(saved[0].recommendationReason, /PR #12/);
  assert.equal(saved[0].results.length, 2);
  assert.equal('patch' in saved[0].results[0].files[0], false);
});

test('breaks equal scores using the lower PR number', async () => {
  mock.method(Comparison, 'create', async doc => ({ _id: 'cmp-tie', ...doc }));

  const fixture = number => ({
    summary: { number, title: `PR ${number}`, body: 'Fixes #3', state: 'open' },
    detail: prDetail(number)
  });

  const fixtures = [fixture(21), fixture(20)];

  githubHandler = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const method = init.method || 'GET';

    if (method === 'GET' && path === '/repos/acme/demo/pulls') {
      return json(fixtures.map(item => item.summary));
    }
    const detail = fixtures.find(item => path === `/repos/acme/demo/pulls/${item.summary.number}`);
    if (method === 'GET' && detail) return json(detail.detail);
    if (method === 'GET' && /\/pulls\/\d+\/files$/.test(path)) return json([]);
    if (method === 'GET' && /\/commits\/sha-\d+\/check-runs$/.test(path)) {
      return json({
        total_count: 1,
        check_runs: [{ status: 'completed', conclusion: 'success' }]
      });
    }
    if (method === 'GET' && /\/commits\/sha-\d+\/status$/.test(path)) {
      return json({ statuses: [] });
    }
    throw new Error(`Unhandled GitHub request: ${method} ${path}`);
  };

  const { status, body } = await api('/api/comparisons/acme/demo/3', {
    method: 'POST',
    body: '{}'
  });

  assert.equal(status, 200);
  assert.equal(body.recommended, 20);
  assert.equal(body.results[0].number, 20);
  assert.match(body.recommendationReason, /tie-breaker/);
});

test('does not persist comparisons when no solutions match', async () => {
  const createMock = mock.method(Comparison, 'create', async doc => ({ _id: 'unused', ...doc }));

  githubHandler = async (url, init = {}) => {
    const path = new URL(url).pathname;
    if ((init.method || 'GET') === 'GET' && path === '/repos/acme/demo/pulls') {
      return json([]);
    }
    throw new Error(`Unhandled GitHub request: ${path}`);
  };

  const { status, body } = await api('/api/comparisons/acme/demo/3', {
    method: 'POST',
    body: '{}'
  });

  assert.equal(status, 200);
  assert.equal(body.id, null);
  assert.equal(body.recommended, null);
  assert.deepEqual(body.results, []);
  assert.equal(createMock.mock.callCount(), 0);
});

test('history normalizes legacy records that lack a saved recommendation', async () => {
  const rows = [
    {
      _id: 'old',
      issueNumber: 3,
      results: [{ number: 4, selected: false }, { number: 5, selected: true }]
    },
    {
      _id: 'new',
      issueNumber: 4,
      recommended: 9,
      recommendationReason: 'PR #9 wins',
      results: []
    }
  ];

  const chain = {
    sort() { return chain; },
    limit() { return chain; },
    async lean() { return rows; }
  };

  const findMock = mock.method(Comparison, 'find', () => chain);

  const { status, body } = await api('/api/comparisons/acme/demo');
  assert.equal(status, 200);
  assert.equal(findMock.mock.callCount(), 1);
  assert.equal(body[0].recommended, 5);
  assert.match(body[0].recommendationReason, /PR #5/);
  assert.equal(body[1].recommended, 9);
  assert.equal(body[1].recommendationReason, 'PR #9 wins');
});

test('action endpoints require authorization and handle missing bodies', async () => {
  const unauthorized = await api('/api/pull-requests/acme/demo/5/close', {
    method: 'POST',
    body: JSON.stringify({ confirm: true })
  });
  assert.equal(unauthorized.status, 403);

  const noBody = await api('/api/pull-requests/acme/demo/5/close', {
    method: 'POST',
    headers: { 'X-Action-Key': 'test-secret' }
  });
  assert.equal(noBody.status, 400);
  assert.equal(noBody.body.error, 'Explicit confirmation required');

  const mergeNoSha = await api('/api/pull-requests/acme/demo/5/merge', {
    method: 'POST',
    headers: { 'X-Action-Key': 'test-secret' },
    body: JSON.stringify({ confirm: true })
  });
  assert.equal(mergeNoSha.status, 400);
});

test('closes an open pull request with explicit confirmation', async () => {
  const calls = [];

  githubHandler = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const method = init.method || 'GET';
    calls.push(`${method} ${path}`);

    if (method === 'GET' && path === '/repos/acme/demo/pulls/5') {
      return json(prDetail(5));
    }
    if (method === 'PATCH' && path === '/repos/acme/demo/pulls/5') {
      assert.deepEqual(JSON.parse(init.body), { state: 'closed' });
      return json({ number: 5, state: 'closed' });
    }
    throw new Error(`Unhandled GitHub request: ${method} ${path}`);
  };

  const { status, body } = await api('/api/pull-requests/acme/demo/5/close', {
    method: 'POST',
    headers: { 'X-Action-Key': 'test-secret' },
    body: JSON.stringify({ confirm: true, sha: 'sha-5' })
  });

  assert.equal(status, 200);
  assert.equal(body.state, 'closed');
  assert.deepEqual(calls, [
    'GET /repos/acme/demo/pulls/5',
    'PATCH /repos/acme/demo/pulls/5'
  ]);
});

test('rejects closing a changed or already closed pull request', async () => {
  githubHandler = async url => {
    const path = new URL(url).pathname;
    if (path === '/repos/acme/demo/pulls/6') {
      return json(prDetail(6, { head: { sha: 'current-sha' } }));
    }
    throw new Error(`Unhandled GitHub request: ${path}`);
  };

  const changed = await api('/api/pull-requests/acme/demo/6/close', {
    method: 'POST',
    headers: { 'X-Action-Key': 'test-secret' },
    body: JSON.stringify({ confirm: true, sha: 'stale-sha' })
  });
  assert.equal(changed.status, 409);

  githubHandler = async url => {
    const path = new URL(url).pathname;
    if (path === '/repos/acme/demo/pulls/7') {
      return json(prDetail(7, { state: 'closed' }));
    }
    throw new Error(`Unhandled GitHub request: ${path}`);
  };

  const closed = await api('/api/pull-requests/acme/demo/7/close', {
    method: 'POST',
    headers: { 'X-Action-Key': 'test-secret' },
    body: JSON.stringify({ confirm: true })
  });
  assert.equal(closed.status, 409);
});

test('merges only when the head SHA matches and retries unknown mergeability', async () => {
  let prReads = 0;
  const calls = [];

  githubHandler = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const method = init.method || 'GET';
    calls.push(`${method} ${path}`);

    if (method === 'GET' && path === '/repos/acme/demo/pulls/8') {
      prReads += 1;
      return json(prDetail(8, { mergeable: prReads === 1 ? null : true }));
    }
    if (method === 'PUT' && path === '/repos/acme/demo/pulls/8/merge') {
      assert.deepEqual(JSON.parse(init.body), { sha: 'sha-8', merge_method: 'merge' });
      return json({ merged: true });
    }
    throw new Error(`Unhandled GitHub request: ${method} ${path}`);
  };

  const stale = await api('/api/pull-requests/acme/demo/8/merge', {
    method: 'POST',
    headers: { 'X-Action-Key': 'test-secret' },
    body: JSON.stringify({ confirm: true, sha: 'old-sha' })
  });
  assert.equal(stale.status, 409);

  prReads = 0;
  const merged = await api('/api/pull-requests/acme/demo/8/merge', {
    method: 'POST',
    headers: { 'X-Action-Key': 'test-secret' },
    body: JSON.stringify({ confirm: true, sha: 'sha-8' })
  });

  assert.equal(merged.status, 200);
  assert.deepEqual(merged.body, { merged: true });
  assert.equal(prReads, 2);
  assert.ok(calls.includes('PUT /repos/acme/demo/pulls/8/merge'));
});

test('caches GET responses when caching is enabled', async () => {
  process.env.GITHUB_CACHE_TTL_MS = '60000';
  let requests = 0;

  githubHandler = async url => {
    requests += 1;
    assert.match(url, /\/repos\/acme\/cached\/issues\?state=open/);
    return json([{ number: 1, title: 'Cached issue' }]);
  };

  const first = await api('/api/issues/acme/cached');
  const second = await api('/api/issues/acme/cached');

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.deepEqual(second.body, first.body);
  assert.equal(requests, 1);
});

test('returns a clear error when GitHub rate limit is exhausted', async () => {
  githubHandler = async () => new Response(
    JSON.stringify({ message: 'API rate limit exceeded' }),
    {
      status: 403,
      headers: {
        'Content-Type': 'application/json',
        'x-ratelimit-remaining': '0'
      }
    }
  );

  const { status, body } = await api('/api/pull-requests/acme/demo');
  assert.equal(status, 429);
  assert.match(body.error, /rate limit/i);
});
