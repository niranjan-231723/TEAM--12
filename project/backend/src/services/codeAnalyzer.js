export function analyzeFiles(files) {
  return {
    changedFiles: files.length,
    additions: files.reduce((s,f) => s + (f.additions || 0), 0),
    deletions: files.reduce((s,f) => s + (f.deletions || 0), 0),
    testFiles: files.filter(f => /(^|\/)(tests?|__tests__)(\/|$)|\.(test|spec)\.[^/]+$/i.test(f.filename)).length,
    files: files.map(({filename,status,additions,deletions}) => ({filename,status,additions,deletions}))
  };
}
