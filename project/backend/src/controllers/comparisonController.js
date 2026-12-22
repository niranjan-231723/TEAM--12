import Comparison from '../models/Comparison.js';
import {
  getPRs,
  getPR,
  getFiles,
  getChecks,
  getStatus
} from '../services/githubService.js';

import { matchesIssue } from '../services/issueMatcher.js';
import { analyzeFiles } from '../services/codeAnalyzer.js';
import { scorePR } from '../services/scoringEngine.js';

export async function compare(req, res) {
  const { owner, repo, issueNumber } = req.params;

  const candidates = (await getPRs(owner, repo))
    .filter(pr => matchesIssue(pr, issueNumber));

  const results = [];

  for (const candidate of candidates) {
    const pr = await getPR(owner, repo, candidate.number);

    if (!matchesIssue(pr, issueNumber) || pr.state !== 'open') {
      continue;
    }

    const [files, checks, status] = await Promise.all([
      getFiles(owner, repo, pr.number),
      getChecks(owner, repo, pr.head.sha),
      getStatus(owner, repo, pr.head.sha)
    ]);

    const analysis = analyzeFiles(files);

    results.push({
      number: pr.number,
      title: pr.title,
      author: pr.user?.login,
      url: pr.html_url,
      sha: pr.head.sha,
      ...analysis,
      ...scorePR(pr, analysis, checks, status)
    });
  }

  // Rank eligible solutions first, then by score.
  // Break equal scores using the lower PR number.
  results.sort((a, b) =>
    Number(b.eligible) - Number(a.eligible) ||
    b.score - a.score ||
    a.number - b.number
  );

  const winner = results.find(r => r.eligible) ?? null;

  const tiedSolutions = winner
    ? results.filter(r =>
        r.eligible && r.score === winner.score
      )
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

  const record = await Comparison.create({
    owner,
    repo,
    issueNumber: Number(issueNumber),
    results
  });

  res.json({
    id: record._id,
    issueNumber: Number(issueNumber),
    recommended: winner?.number ?? null,
    recommendationReason,
    results
  });
}

export async function history(req, res) {
  res.json(
    await Comparison.find({
      owner: req.params.owner,
      repo: req.params.repo
    })
      .sort({ createdAt: -1 })
      .limit(50)
  );
}