export function matchesIssue(pr, number) {
  const body = pr.body || '';
  const re = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)\b/gi;
  return [...body.matchAll(re)].some(m => Number(m[1]) === Number(number));
}
