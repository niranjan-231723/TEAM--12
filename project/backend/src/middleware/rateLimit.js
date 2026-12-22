const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX = 300;

export function rateLimit(options = {}) {
  const windowMs = Number(options.windowMs ?? process.env.RATE_LIMIT_WINDOW_MS) || DEFAULT_WINDOW_MS;
  const max = Number(options.max ?? process.env.RATE_LIMIT_MAX) || DEFAULT_MAX;
  const hits = new Map();

  return function limit(req, res, next) {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = hits.get(key);

    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Try again later.' });
    }

    if (hits.size > 5000) {
      for (const [ip, value] of hits) {
        if (value.reset <= now) hits.delete(ip);
      }
    }

    next();
  };
}
