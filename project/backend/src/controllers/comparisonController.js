import Comparison from '../models/Comparison.js';
import {
  getPRs,
  getPRReady,
  getFiles,
  getChecks,
  getStatus
} from '../services/githubService.js';

import { matchesIssue } from '../services/issueMatcher.js';
import { analyzeFiles } from '../services/codeAnalyzer.js';
import { scorePR } from '../services/scoringEngine.js';

async function mapLimit(items, limit, fn) {
  const output = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      output[current] = await fn(items[current], current);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  );

  return output;
}

function githubConcurrency() {
  const raw = Number(process.env.GITHUB_CONCURRENCY);
  if (!Number.isFinite(raw) || raw < 1) return 4;
  return Math.min(8, Math.floor(raw));
}

export async function compare(req, res) {
  const { owner, repo, issueNumber } = req.params;
  const limit = githubConcurrency();

  const candidates = (await getPRs(owner, repo))
    .filter(pr => matchesIssue(pr, issueNumber));

  const detailed = await mapLimit(candidates, limit, candidate =>
    getPRReady(owner, repo, candidate.number)
  );

  const openCandidates = detailed.filter(
    pr => pr && matchesIssue(pr, issueNumber) && pr.state === 'open'
  );

  const results = await mapLimit(openCandidates, limit, async pr => {
    const [files, checks, status] = await Promise.all([
      getFiles(owner, repo, pr.number),
      getChecks(owner, repo, pr.head.sha),
      getStatus(owner, repo, pr.head.sha)
    ]);

    const analysis = analyzeFiles(files);

    return {
      number: pr.number,
      title: pr.title,
      author: pr.user?.login,
      url: pr.html_url,
      sha: pr.head.sha,
      ...analysis,
      ...scorePR(pr, analysis, checks, status)
    };
  });

  // Rank eligible solutions first, then by score.
  // Break equal scores using the lower PR number.
  results.sort((a, b) =>
    Number(b.eligible) - Number(a.eligible) ||
    b.score - a.score ||
    a.number - b.number
  );

  const winner = results.find(r => r.eligible) ?? null;

  const tiedSolutions = winner
    ? results.filter(r => r.eligible && r.score === winner.score)
    : [];

  let recommendationReason = 'No eligible solution found.';

  if (winner) {
    recommendationReason = tiedSolutions.length > 1
      ? `Multiple solutions scored ${winner.score}/100. PR #${winner.number} was selected using the lower PR number as the tie-breaker.`
      : `PR #${winner.number} has the highest eligible score of ${winner.score}/100.`;
  }

  // Mark exactly one winning solution as selected.
  for (const result of results) {
    result.selected = result.number === winner?.number;
  }

  let record = null;
  if (results.length > 0) {
    record = await Comparison.create({
      owner,
      repo,
      issueNumber: Number(issueNumber),
      recommended: winner?.number ?? null,
      recommendationReason,
      results
    });
  }

  res.json({
    id: record?._id ?? null,
    issueNumber: Number(issueNumber),
    recommended: winner?.number ?? null,
    recommendationReason,
    results
  });
}

export async function history(req, res) {
  const items = await Comparison.find({
    owner: req.params.owner,
    repo: req.params.repo
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  res.json(
    items.map(item => {
      const legacyWinner = Array.isArray(item.results)
        ? item.results.find(result => result?.selected)
        : null;
      const recommended = item.recommended ?? legacyWinner?.number ?? null;

      return {
        ...item,
        recommended,
        recommendationReason:
          item.recommendationReason ||
          (recommended != null
            ? `PR #${recommended} was selected in this saved comparison.`
            : 'No eligible solution found.')
      };
    })
  );
}
