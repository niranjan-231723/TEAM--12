export function scorePR(pr, analysis, checks, status) {
  const runs = checks.check_runs || [];
  const states = status.statuses || [];
  const failed = runs.some(c => c.status === 'completed' && !['success','neutral','skipped'].includes(c.conclusion)) || states.some(s => ['failure','error'].includes(s.state));
  const pending = runs.some(c => c.status !== 'completed') || states.some(s => s.state === 'pending');
  const passed = !failed && !pending && (runs.length > 0 || states.length > 0);
  const ci = failed ? 'failed' : pending ? 'pending' : passed ? 'passed' : 'unknown';
  const breakdown = { ci: passed ? 50 : 0, tests: analysis.testFiles ? 20 : 0,
    smallChange: analysis.additions + analysis.deletions <= 100 ? 15 : 0,
    mergeable: pr.mergeable === true ? 15 : 0 };
  return { score: Object.values(breakdown).reduce((a,b) => a+b,0), breakdown, ci,
    eligible: ci === 'passed' && pr.mergeable === true && !pr.draft && pr.state === 'open' };
}
