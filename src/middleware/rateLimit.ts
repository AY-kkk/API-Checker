import { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
}

interface RateLimitEntry {
  resetAt: number;
  count: number;
}

export function createRateLimitMiddleware(options: RateLimitOptions) {
  const requestBuckets = new Map<string, RateLimitEntry>();

  return function rateLimit(req: Request, res: Response, next: NextFunction) {
    const now = Date.now();
    const clientKey = getClientKey(req);
    const currentEntry = requestBuckets.get(clientKey);

    if (!currentEntry || currentEntry.resetAt <= now) {
      requestBuckets.set(clientKey, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    currentEntry.count += 1;
    if (currentEntry.count > options.maxRequests) {
      const retryAfterSeconds = Math.ceil((currentEntry.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        error: '请求过于频繁，请稍后重试。',
      });
    }

    return next();
  };
}

function getClientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}
