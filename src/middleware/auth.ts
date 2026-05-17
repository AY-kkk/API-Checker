import { NextFunction, Request, Response } from 'express';

export interface AuthOptions {
  enabled: boolean;
  token?: string;
}

export function createAuthMiddleware(options: AuthOptions) {
  return function requireAuth(req: Request, res: Response, next: NextFunction) {
    if (!options.enabled) {
      return next();
    }

    const expectedToken = options.token;
    if (!expectedToken) {
      return res.status(500).json({ success: false, error: '认证配置缺失。' });
    }

    const authorizationHeader = req.header('authorization') || '';
    const token = extractBearerToken(authorizationHeader);

    if (!token) {
      return res.status(401).json({ success: false, error: '缺少 Authorization Bearer Token。' });
    }

    if (token !== expectedToken) {
      return res.status(403).json({ success: false, error: 'Authorization Bearer Token 不正确。' });
    }

    return next();
  };
}

function extractBearerToken(authorizationHeader: string): string {
  const [scheme, ...tokenParts] = authorizationHeader.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer') return '';
  return tokenParts.join(' ').trim();
}
