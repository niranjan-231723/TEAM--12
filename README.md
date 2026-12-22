# Impact — Intelligent Code Solution Selector

Impact helps maintainers choose the best pull request for an open GitHub issue. It loads a repository, finds PRs linked to an issue (for example `Fixes #3`), analyzes their diffs and CI status, scores them out of 100, recommends a single solution, and stores comparison history in MongoDB. Maintainers can optionally close or merge a PR from the app with an action key.

This is a hackathon prototype; ranking is heuristic, not a correctness proof. Review the actual code before merging.

## Project structure
- `project/frontend/` — React + Vite single-page app (Overview, Issues, Pull requests, Compare, History)
- `project/backend/` — Express + Mongoose API integrating with the GitHub REST API
- `netlify.toml` — builds the frontend and serves the API as a Netlify function

## Local setup
Requirements: Node.js 22+, MongoDB (local or Atlas).

1. Backend:
   ```bash
   cd project/backend
   cp .env.example .env
   # set MONGODB_URI, GITHUB_TOKEN, CLIENT_URL, and ACTION_KEY (for close/merge)
   npm install
   npm test
   npm run dev
   ```
   Health check: <http://127.0.0.1:5000/api/health>

2. Frontend:
   ```bash
   cd project/frontend
   npm install
   npm run dev
   ```
   Open <http://127.0.0.1:5173>. In development the frontend calls `http://127.0.0.1:5000/api`; set `VITE_API_URL` to point elsewhere.

Never commit `.env`. Use a least-privilege GitHub token; write permissions are only needed if close/merge is enabled.

## API
- `GET /api/health`
- `POST /api/repositories` — JSON `{ "url": "https://github.com/owner/repo" }`
- `GET /api/issues/:owner/:repo`
- `GET /api/issues/:owner/:repo/:issueNumber/pull-requests`
- `GET /api/pull-requests/:owner/:repo`
- `POST /api/comparisons/:owner/:repo/:issueNumber` — computes, ranks, saves and returns a comparison
- `GET /api/comparisons/:owner/:repo` — last 50 saved comparisons
- `POST /api/pull-requests/:owner/:repo/:prNumber/close` — JSON `{ "confirm": true }` (optional `sha` pins the reviewed head commit)
- `POST /api/pull-requests/:owner/:repo/:prNumber/merge` — JSON `{ "confirm": true, "sha": "HEAD_SHA" }`

Close and merge require the `X-Action-Key` header matching `ACTION_KEY`; both are disabled if `ACTION_KEY` is unset. This is not user authentication — add real auth, repository authorization and CSRF protections before any public deployment.

## Matching and scoring
- A PR is linked to an issue when its body contains a closing keyword (`close`/`fix`/`resolve`, any tense) followed by `#<issueNumber>`.
- Score breakdown (maximum 100):
  - CI passed: 40
  - Test files changed: 20
  - Total changes ≤ 100 lines: 10
  - PR is mergeable: 10
  - Low complexity indicators in added lines: up to 10
  - Low duplicated added lines: up to 10
- A PR is eligible only when it is open, non-draft, mergeable and has observed passing CI (check runs or legacy statuses).
- Eligible PRs rank first, then by score descending, then by lower PR number. Ties are explained in `recommendationReason`.
- If GitHub has not finished computing mergeability (`mergeable: null`), the backend retries briefly before scoring.

Comparisons with no matching PRs are not stored. Saved comparisons keep summaries and file metadata, not raw patches.

## Backend hardening
- In-memory TTL cache for GitHub GET requests (`GITHUB_CACHE_TTL_MS`, default 60s) with per-repo invalidation after close/merge.
- Bounded concurrency for comparison GitHub calls (`GITHUB_CONCURRENCY`, default 4).
- Retries/backoff for transient GitHub failures and clear `429` responses for exhausted rate limits (`GITHUB_MAX_RETRIES`, `GITHUB_RETRY_BASE_MS`).
- In-memory rate limiting per IP (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`).
- Security headers, configurable CORS origins (`CLIENT_URL`, comma-separated), 32kb JSON limit, structured 4xx errors and logged 5xx errors.
- Param validation and safe GitHub URL parsing; merge requires matching head SHA; close rejects stale optional SHA.

## CI and tests
- `cd project/backend && npm test` runs 33 unit and API tests using Node's built-in test runner with mocked GitHub responses and mocked persistence.
- `.github/workflows/backend-tests.yml` runs backend unit tests on PRs. No live GitHub or MongoDB credentials are used in tests.
