export function scorePR(pr, analysis, checks, status) {
  const runs = checks?.check_runs || [];
  const states = status?.statuses || [];

  const failed =
    runs.some(c =>
      c.status === 'completed' &&
      [
        'failure',
        'timed_out',
        'cancelled',
        'action_required',
        'startup_failure'
      ].includes(c.conclusion)
    ) ||
    states.some(s =>
      ['failure', 'error'].includes(s.state)
    );

  const pending =
    runs.some(c => c.status !== 'completed') ||
    states.some(s => s.state === 'pending');

  const passed =
    !failed &&
    !pending &&
    (
      runs.some(c => c.conclusion === 'success') ||
      states.some(s => s.state === 'success')
    );

  const ci = failed ? 'failed' :
    pending ? 'pending' :
    passed ? 'passed' : 'unknown';

  const totalChanges =
    analysis.additions + analysis.deletions;

  const complexity =
    analysis.metrics?.complexityIndicators || 0;

  const duplicates =
    analysis.metrics?.duplicateLines || 0;

  const patchesAvailable =
    (analysis.files || []).some(
      f => f.metrics?.patchAvailable
    );

  const breakdown = {
    ci: passed ? 40 : 0,

    tests: analysis.testFiles > 0 ? 20 : 0,

    smallChange: totalChanges <= 100 ? 10 : 0,

    mergeable: pr.mergeable === true ? 10 : 0,

    complexity: patchesAvailable
      ? Math.max(0, 10 - complexity)
      : 0,

    duplication: patchesAvailable
      ? Math.max(0, 10 - duplicates * 2)
      : 0
  };

  const score = Object.values(breakdown)
    .reduce((sum, value) => sum + value, 0);

  const eligible =
    ci === 'passed' &&
    pr.mergeable === true &&
    !pr.draft &&
    pr.state === 'open';

  return {
    score,
    breakdown,
    ci,
    eligible
  };
}