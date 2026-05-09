import nock from 'nock';
import { executeRequest } from '../src/executor';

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
});
