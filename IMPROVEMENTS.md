# Backend Hardening & Fixes Report

**Branch:** `fix/backend-hardening`  
**Base:** `backend-update` (`cbb4dbf`, "UI modification")  
**Status:** committed locally on the feature branch; not merged and not pushed.

## Summary

This pass fixed the issues identified in the backend analysis report: unsafe request body access, missing recommendation fields in saved history, unresolved GitHub mergeability, GitHub rate-limit/timeout handling, sequential comparison fetching, unbounded history payloads, missing DB index, weak operational safeguards, and missing API-level tests.

The frontend was not modified; all API response shapes remain compatible. History records now correctly return `recommended` and `recommendationReason`, which also fixes the History → View flow in the existing UI.

## Changes by area

### Security & input handling
- **Reverted the leaked MongoDB credential** from `.env.example` (the working tree was already clean when work started; `.env.example` now uses the safe local URI and documents optional tuning variables).
- Removed the unused legacy `project/backend/github_service.py` duplicate.
- Added defensive body handling in close/merge controllers: missing/non-object JSON bodies return `400` instead of throwing a `500`.
- Added strict repo-name length validation (max 100 chars) alongside the existing character and traversal checks.
- Added `X-Action-Key` constant-time authorization tests; close and merge remain fail-closed when `ACTION_KEY` is unset.
- Close now rejects a stale optional `sha` (the frontend already sends the PR head SHA), preventing closing a changed PR.
- Malformed JSON returns `400 { error: "Invalid JSON body" }`.
- Added baseline security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) and disabled `X-Powered-By`.
- CORS origins are configurable as a comma-separated `CLIENT_URL` list (defaults include both `localhost:5173` and `127.0.0.1:5173`).

### GitHub integration reliability
- Added an in-memory TTL cache for GitHub GET requests (`GITHUB_CACHE_TTL_MS`, default `60000`; `0` disables). Cached values are cloned so callers cannot mutate shared state.
- Added cache invalidation for a repository after successful close/merge actions.
- Added retries with exponential backoff for network failures, `5xx`, `429`, and rate-limit `403` responses (`GITHUB_MAX_RETRIES`, `GITHUB_RETRY_BASE_MS`).
- Exhausted GitHub rate limits now return `429` with a clear message (with `Retry-After` guidance) instead of a raw `403`.
- Request timeouts are mapped to `504`, other network failures to `502`.
- Added `getPRReady`: retries briefly when GitHub returns `mergeable: null` before scoring or merging (`MERGEABLE_RETRIES`, `MERGEABLE_RETRY_MS`).
- Check-run retrieval now paginates beyond the first 100 runs when needed.
- List endpoints (`getIssues`, `getPRs`, `getFiles`) and check-run retrieval now follow GitHub's cursor-based pagination (`Link` header, `rel="next"`) instead of the page-based `page` parameter, which GitHub rejects for large datasets.
- `server.js` supports a configurable `HOST` environment variable (defaults to `127.0.0.1`).

### Comparison engine & persistence
- Replaced sequential PR detail/file fetching with bounded concurrency (`GITHUB_CONCURRENCY`, default `4`, capped at `8`).
- Comparison-scoring and ranking behavior is preserved (eligible-first, score descending, lower PR number tie-break).
- Raw patches are no longer included in file analysis output or saved history, reducing payload size and DB bloat.
- Comparisons with zero matching PRs are no longer persisted; the API returns `id: null`, `recommended: null`, `results: []`.
- `Comparison` schema now stores `recommended` and `recommendationReason` (so saved history reproduces the recommendation) and has a compound index on `{ owner, repo, createdAt }`.
- `GET /comparisons/:owner/:repo` uses `.lean()` and normalizes older records that lack the saved recommendation fields by deriving the winner from `selected` results.

### Operational safeguards
- Added in-memory per-IP rate limiting (`RATE_LIMIT_MAX`, default `300`; `RATE_LIMIT_WINDOW_MS`, default `60000`) with `429` and `Retry-After` headers.
- `errorHandler` logs 5xx errors server-side while still returning a generic message to clients.
- `asyncHandler` formatting cleaned up.
- Updated `.env.example` with documented optional configuration.
- Updated `README.md` to reflect the actual project structure, scoring rules, hardening options, and setup.

### Tests
- Added `project/backend/tests/api.test.js` — integration-style tests using a real Express server and mocked GitHub requests / mocked Mongoose persistence:
  - health + security headers
  - malformed JSON handling
  - invalid route params
  - repository URL validation + normalization
  - issue filtering
  - full compare flow, ranking, persistence, patch stripping
  - tie-breaking by lower PR number
  - empty-comparison non-persistence
  - legacy history normalization
  - action authorization and missing body handling
  - close success, stale SHA and already-closed rejection
  - merge SHA validation, unknown-mergeability retry, successful merge
  - GET caching
  - GitHub rate-limit error mapping
- Existing service tests remain and pass.

## Verification

```bash
cd project/backend && npm test
# 33 tests, 33 passed, 0 failed

cd project/frontend && npm run build
# vite build successful
```

## Configuration reference

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `5000` | Backend port |
| `HOST` | `127.0.0.1` | Bind host |
| `MONGODB_URI` | — | MongoDB connection string (required to start server) |
| `GITHUB_TOKEN` | — | GitHub token; avoids 60 req/hr anonymous limit |
| `CLIENT_URL` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated CORS origins |
| `ACTION_KEY` | — | Enables close/merge authorization when set |
| `RATE_LIMIT_MAX` | `300` | Requests per window per IP |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate-limit window |
| `GITHUB_CACHE_TTL_MS` | `60000` | GitHub GET cache TTL (`0` disables) |
| `GITHUB_CONCURRENCY` | `4` | Parallel GitHub PR worker limit (max 8) |
| `GITHUB_MAX_RETRIES` | `2` | Retries for transient GitHub errors |
| `GITHUB_RETRY_BASE_MS` | `400` | Exponential backoff base |
| `MERGEABLE_RETRIES` | `2` | Retries while `mergeable` is `null` |
| `MERGEABLE_RETRY_MS` | `500` | Base wait between mergeability retries |

## Git workflow used

```bash
git status
git branch -vv
git switch -c fix/backend-hardening     # isolated branch from current HEAD (backend-update)
# ... implementation & tests ...
git add <changed files>
git commit -m "Harden backend API, GitHub integration and persistence"
```

- Work stays on `fix/backend-hardening`.
- `backend-update` and `main` are untouched by this work.
- No merge and no push were performed.
- To review: `git diff backend-update..fix/backend-hardening` or open the branch locally.

## Remaining recommended follow-ups (not done here)

1. Rotate the MongoDB Atlas credential that was briefly present in `.env.example` (treat it as compromised), and audit Git history if it was ever committed in another branch.
2. Add real user authentication and per-repository authorization instead of a shared `ACTION_KEY`.
3. Move rate-limit/cache state to Redis if deploying multiple serverless/backend instances.
4. Consider background jobs for large repositories to avoid serverless time limits.
5. Optionally remove unrelated legacy root files (`addition.js`, `addition.py`, `project/backend/tests/addition.test.js`) if they are no longer part of the project.
