export function analyzeFiles(files) {
  const testFiles = files.filter(f =>
    /(^|\/)(tests?|__tests__)(\/|$)|\.(test|spec)\.[^/]+$/i.test(f.filename)
  ).length;

  const additions = files.reduce(
    (sum, f) => sum + (f.additions || 0), 0
  );

  const deletions = files.reduce(
    (sum, f) => sum + (f.deletions || 0), 0
  );

  const analyzedFiles = files.map(f => {
    const patch = f.patch || null;

    const addedLines = (patch || '')
      .split('\n')
      .filter(line =>
        line.startsWith('+') && !line.startsWith('+++')
      )
      .map(line => line.slice(1).trim())
      .filter(line => line.length > 0);

    const extension = f.filename
      .split('.').pop().toLowerCase();

    const complexityIndicators = addedLines.reduce(
      (count, line) =>
        count + (
          line.match(/\b(if|else|for|while|case|catch)\b/g)
          || []
        ).length,
      0
    );

    const lineCounts = new Map();

    for (const line of addedLines) {
      if (line.length >= 15) {
        lineCounts.set(
          line, (lineCounts.get(line) || 0) + 1
        );
      }
    }

    const duplicateLines = [...lineCounts.values()]
      .reduce((sum, count) => sum + count - 1, 0);

    return {
      filename: f.filename,
      status: f.status,
      extension,
      additions: f.additions || 0,
      deletions: f.deletions || 0,
      patch,
      metrics: {
        patchAvailable: patch !== null,
        addedCodeLines: addedLines.length,
        complexityIndicators,
        duplicateLines
      }
    };
  });

  const metrics = {
    complexityIndicators: analyzedFiles.reduce(
      (sum, f) => sum + f.metrics.complexityIndicators, 0
    ),
    duplicateLines: analyzedFiles.reduce(
      (sum, f) => sum + f.metrics.duplicateLines, 0
    )
  };

  return {
    changedFiles: files.length,
    additions,
    deletions,
    testFiles,
    metrics,
    files: analyzedFiles
  };
}