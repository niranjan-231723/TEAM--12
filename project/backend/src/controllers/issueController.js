import { getIssues, getPRs } from '../services/githubService.js';
import { matchesIssue } from '../services/issueMatcher.js';
export async function issues(req,res) {
  const {owner,repo}=req.params;
  res.json((await getIssues(owner,repo)).filter(i => !i.pull_request));
}
export async function issuePRs(req,res) {
  const {owner,repo,issueNumber}=req.params;
  res.json((await getPRs(owner,repo)).filter(pr => matchesIssue(pr,issueNumber)));
}
