export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    next(err);
    return;
  }

  const status =
    Number.isInteger(err.status) && err.status >= 400 && err.status < 600
      ? err.status
      : err.type === 'entity.parse.failed'
        ? 400
        : 500;

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
  }

  const message =
    status === 500
      ? 'Internal server error'
      : err.type === 'entity.parse.failed'
        ? 'Invalid JSON body'
        : err.message;

  res.status(status).json({ error: message });
}

export const asyncHandler = fn => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
