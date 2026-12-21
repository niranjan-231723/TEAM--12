import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesIssue } from '../src/services/issueMatcher.js';
import { parseRepoUrl } from '../src/utils/parseRepoUrl.js';
test('matches closing keywords and exact issue number',()=>{
 assert.equal(matchesIssue({body:'Fixes #3'},3),true);
 assert.equal(matchesIssue({body:'Fixes #30'},3),false);
 assert.equal(matchesIssue({body:'Related to #3'},3),false);
});
test('repository URL validation',()=>{
 assert.deepEqual(parseRepoUrl('https://github.com/example/demo.git'),{owner:'example',repo:'demo'});
 assert.throws(()=>parseRepoUrl('https://example.com/a/b'));
});
