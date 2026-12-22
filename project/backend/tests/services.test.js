import test from 'node:test';
import assert from 'node:assert/strict';

import { analyzeFiles } from '../src/services/codeAnalyzer.js';
import { matchesIssue } from '../src/services/issueMatcher.js';
import { scorePR } from '../src/services/scoringEngine.js';
import { parseRepoUrl } from '../src/utils/parseRepoUrl.js';

// Test 1: Analyze changed files
test('Analyze changed files correctly', () => {
  const files = [
    {
      filename: 'src/addition.js',
      status: 'modified',
      additions: 10,
      deletions: 2
    }
  ];

  const result = analyzeFiles(files);

  assert.equal(result.changedFiles, 1);
  assert.equal(result.additions, 10);
  assert.equal(result.deletions, 2);
});

// Test 2: Detect test files
test('Detect test files correctly', () => {
  const files = [
    {
      filename: 'tests/addition.test.js',
      status: 'added',
      additions: 20,
      deletions: 0
    }
  ];

  const result = analyzeFiles(files);

  assert.equal(result.testFiles, 1);
});

// Test 3: Match linked issue
test('Match a linked GitHub issue', () => {
  const pr = {
    body: 'Closes #3'
  };

  assert.equal(matchesIssue(pr, 3), true);
  assert.equal(matchesIssue(pr, 4), false);
});

// Test 4: Handle missing PR description
test('Handle empty PR description', () => {
  assert.equal(matchesIssue({ body: null }, 3), false);
});

// Test 5: Parse GitHub repository URL
test('Parse valid repository URL', () => {
  const result = parseRepoUrl(
    'https://github.com/example/demo'
  );

  assert.equal(result.owner, 'example');
  assert.equal(result.repo, 'demo');
});

// Test 6: Reject invalid repository URL
test('Reject invalid repository URL', () => {
  assert.throws(() => {
    parseRepoUrl('https://example.com/user/repo');
  });
});

// Test 7: Score a successful PR
test('Calculate successful PR score', () => {
  const pr = {
    mergeable: true,
    draft: false,
    state: 'open'
  };

  const analysis = {
    testFiles: 1,
    additions: 20,
    deletions: 5,
    files: [
      {
        filename: 'src/example.js',
        metrics: {
          patchAvailable: true
        }
      }
    ]
  };

  const checks = {
    check_runs: [
      {
        status: 'completed',
        conclusion: 'success'
      }
    ]
  };

  const status = {
    statuses: []
  };

  const result = scorePR(pr, analysis, checks, status);

  assert.equal(result.score, 100);
  assert.equal(result.ci, 'passed');
  assert.equal(result.eligible, true);
});

// Test 8: Handle failed CI
test('Reject PR with failed CI', () => {
  const pr = {
    mergeable: true,
    draft: false,
    state: 'open'
  };

  const analysis = {
    testFiles: 1,
    additions: 10,
    deletions: 2
  };

  const checks = {
    check_runs: [
      {
        status: 'completed',
        conclusion: 'failure'
      }
    ]
  };

  const result = scorePR(
    pr,
    analysis,
    checks,
    { statuses: [] }
  );

  assert.equal(result.ci, 'failed');
  assert.equal(result.eligible, false);
});