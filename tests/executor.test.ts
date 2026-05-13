import nock from 'nock';
import { executeRequest } from '../src/executor';

jest.mock('dns/promises', () => ({
  lookup: jest.fn(async () => [{ address: '93.184.216.34', family: 4 }]),
}));

describe('Probing Engine', () => {
  afterEach(() => {
    nock.cleanAll();
  });

  it('should successfully execute a GET request and record duration', async () => {
    nock('https://api.example.com')
      .get('/users')
      .reply(200, { id: 1, name: 'Alice' }, { 'x-custom-header': 'test' });

    const result = await executeRequest({
      url: 'https://api.example.com/users',
      method: 'GET',
      headers: {}
    });

    expect(result.success).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(result.data).toEqual({ id: 1, name: 'Alice' });
    expect(result.headers['x-custom-header']).toBe('test');
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('should capture 404 responses without throwing', async () => {
    nock('https://api.example.com')
      .post('/data')
      .reply(404, { error: 'Not Found' });

    const result = await executeRequest({
      url: 'https://api.example.com/data',
      method: 'POST',
      headers: {},
      body: { test: true }
    });

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(404);
    expect(result.data).toEqual({ error: 'Not Found' });
  });

  it('should handle network errors gracefully', async () => {
    nock('https://api.example.com')
      .get('/timeout')
      .replyWithError(new Error('Network timeout'));

    const result = await executeRequest({
      url: 'https://api.example.com/timeout',
      method: 'GET',
      headers: {}
    });

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(0);
    expect(result.error).toContain('Network timeout');
  });

  it('should block localhost requests before execution', async () => {
    const result = await executeRequest({
      url: 'http://127.0.0.1/admin',
      method: 'GET',
      headers: {}
    });

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(0);
    expect(result.error).toContain('禁止访问');
  });
});
