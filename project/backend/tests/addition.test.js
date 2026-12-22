import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(
  new URL('../../../addition.js', import.meta.url),
  'utf8'
);

const add = runInNewContext(
  `${source}\n;add;`,
  {},
  { timeout: 1000 }
);

const cases = [
  [2, 3, 5],
  [-2, -3, -5],
  [-2, 3, 1],
  [0, 0, 0],
  [1.5, 2.5, 4]
];

for (const [a, b, expected] of cases) {
  test(`add(${a}, ${b}) returns ${expected}`, () => {
    assert.equal(add(a, b), expected);
  });
}