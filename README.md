# Intelligent Code Solution Selector — backend bundle

This is a local hackathon prototype, not a production service. Frontend is not included. Copy `.github/`, `.gitignore` and `project/backend/` into your repository root after backing up existing work. Review any existing workflows before replacing them.

## Setup (PowerShell)
1. Install Node.js 22+ and MongoDB locally, or use a MongoDB Atlas connection string.
2. From the repository root: `cd project/backend`, `Copy-Item .env.example .env`, then edit `.env`.
3. Set `MONGODB_URI`, `GITHUB_TOKEN` (GitHub token with repository read permissions; for merge/close, appropriate write permissions), `CLIENT_URL`, and optionally a strong `ACTION_KEY`. Never commit `.env`.
4. `npm install`, `npm test`, `npm run dev`. Open http://127.0.0.1:5000/api/health . Database must be running.

## API
- POST `/api/repositories` JSON `{ "url": "https://github.com/owner/repo" }`
- GET `/api/issues/:owner/:repo`
- GET `/api/issues/:owner/:repo/:issueNumber/pull-requests`
- GET `/api/pull-requests/:owner/:repo`
- POST `/api/comparisons/:owner/:repo/:issueNumber` (computes and saves)
- GET `/api/comparisons/:owner/:repo` (last 50)
- POST `/api/pull-requests/:owner/:repo/:prNumber/close` JSON `{ "confirm": true }`
- POST `/api/pull-requests/:owner/:repo/:prNumber/merge` JSON `{ "confirm": true, "sha": "HEAD_SHA" }`

Action endpoints require the `X-Action-Key` header matching ACTION_KEY; disabled if unset. Do not put the key in browser code. Server binds to localhost. This is not user authentication; add proper authentication, repository authorization, rate limiting and CSRF protections before any deployment. Use a least-privilege token.

PRs must contain e.g. `Fixes #3` in their body to match issue 3. Ranking is heuristic, not a correctness proof: CI 50, test files 20, small change 15, mergeable 15. Only non-draft, mergeable PRs with observed passing CI are recommended. Check runs are limited to the first 100; legacy status checks are also considered. GitHub may report mergeability as unknown; retry later. Review actual code and required checks before merging. No automatic closing or merging. GitHub branch protections still apply. Comparisons are saved in MongoDB. GitHub API rate limits apply.

## CI
`.github/workflows/backend-tests.yml` runs unit tests on backend PRs. Integration with GitHub and MongoDB requires local credentials and is not exercised by unit tests.
