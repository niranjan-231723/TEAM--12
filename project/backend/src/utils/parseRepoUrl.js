export function parseRepoUrl(input) {
  let url;
  try { url = new URL(input); } catch { throw Object.assign(new Error('Invalid GitHub repository URL'), { status: 400 }); }
  const parts = url.pathname.split('/').filter(Boolean);
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.port || parts.length !== 2 || !parts.every(x => /^[a-zA-Z0-9_.-]+$/.test(x))) {
    throw Object.assign(new Error('Use https://github.com/owner/repo'), { status: 400 });
  }
  const [owner, raw] = parts; const repo = raw.replace(/\.git$/, '');
  if (!repo || owner === '.' || owner === '..' || repo === '.' || repo === '..') throw Object.assign(new Error('Invalid repository'), { status: 400 });
  return { owner, repo };
}
