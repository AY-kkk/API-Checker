import { getServerConfig } from '../src/config';
import { createAuthMiddleware } from '../src/middleware/auth';
import { createRateLimitMiddleware } from '../src/middleware/rateLimit';

function createMockResponse() {
  return {
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
}

function createMockRequest(headers: Record<string, string> = {}, ip = '127.0.0.2') {
  return {
    ip,
    socket: { remoteAddress: ip },
    header: (name: string) => headers[name.toLowerCase()],
  };
}

describe('API protection middleware', () => {
  it('requires API_CHECKER_AUTH_TOKEN in production', () => {
    expect(() => getServerConfig({ NODE_ENV: 'production' })).toThrow('API_CHECKER_AUTH_TOKEN');
  });

  it('allows development mode without auth token', () => {
    const config = getServerConfig({ NODE_ENV: 'development' });
    expect(config.authEnabled).toBe(false);
  });

  it('rejects requests without bearer token when auth is enabled', () => {
    const middleware = createAuthMiddleware({ enabled: true, token: 'server-token' });
    const response = createMockResponse();
    const next = jest.fn();

    middleware(createMockRequest() as any, response as any, next);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects requests with the wrong bearer token', () => {
    const middleware = createAuthMiddleware({ enabled: true, token: 'server-token' });
    const response = createMockResponse();
    const next = jest.fn();

    middleware(createMockRequest({ authorization: 'Bearer wrong-token' }) as any, response as any, next);

    expect(response.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('accepts requests with the correct bearer token', () => {
    const middleware = createAuthMiddleware({ enabled: true, token: 'server-token' });
    const response = createMockResponse();
    const next = jest.fn();

    middleware(createMockRequest({ authorization: 'Bearer server-token' }) as any, response as any, next);

    expect(response.status).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('rate limits repeated requests from the same client', () => {
    const middleware = createRateLimitMiddleware({ windowMs: 60_000, maxRequests: 1 });
    const firstResponse = createMockResponse();
    const secondResponse = createMockResponse();
    const next = jest.fn();
    const request = createMockRequest({}, '203.0.113.10') as any;

    middleware(request, firstResponse as any, next);
    middleware(request, secondResponse as any, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(secondResponse.status).toHaveBeenCalledWith(429);
    expect(secondResponse.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
  });
});
