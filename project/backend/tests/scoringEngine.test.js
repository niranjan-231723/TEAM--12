import test from 'node:test';
import assert from 'node:assert/strict';
import { scorePR } from '../src/services/scoringEngine.js';
import { analyzeFiles } from '../src/services/codeAnalyzer.js';

const pr = {
  state: 'open',
  mergeable: true,
  draft: false
};

const analysis = analyzeFiles([
  {
    filename: 'tests/a.test.js',
    additions: 10,
    deletions: 1
  }
]);

test('passing checks without patch score 80', () => {
  const result = scorePR(
    pr,
    analysis,
    {
      check_runs: [
        { status: 'completed', conclusion: 'success' }
      ]
    },
    { statuses: [] }
  );

  assert.equal(result.score, 80);
  assert.equal(result.eligible, true);
});

test('passing checks with clean patch score 100', () => {
  const analysisWithPatch = analyzeFiles([
    {
      filename: 'tests/a.test.js',
      additions: 10,
      deletions: 1,
      patch: '+assert.equal(2 + 3, 5);'
    }
  ]);

  const result = scorePR(
    pr,
    analysisWithPatch,
    {
      check_runs: [
        { status: 'completed', conclusion: 'success' }
      ]
    },
    { statuses: [] }
  );

  assert.equal(result.score, 100);
  assert.equal(result.eligible, true);
});

test('missing or failing CI is not eligible', () => {
  assert.equal(
    scorePR(pr, analysis, { check_runs: [] },
      { statuses: [] }).eligible,
    false
  );

  assert.equal(
    scorePR(pr, analysis, {
      check_runs: [
        { status: 'completed', conclusion: 'failure' }
      ]
    }, { statuses: [] }).eligible,
    false
  );
});