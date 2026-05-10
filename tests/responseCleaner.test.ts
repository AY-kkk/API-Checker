import { cleanResponseData } from '../src/utils/responseCleaner';

describe('Response Cleaner', () => {
  it('should return plain object as is', () => {
    const data = { id: 1, name: 'test' };
    expect(cleanResponseData(data)).toEqual(data);
  });

  it('should parse valid JSON string', () => {
    const data = '{"id": 1, "name": "test"}';
    expect(cleanResponseData(data)).toEqual({ id: 1, name: 'test' });
  });

  it('should extract JSON from SSE streams', () => {
    const sseData = `
data: {"choices":[{"delta":{"content":"#"}}]}

data: {"choices":[{"delta":{"content":" Response"}}]}
    `;
    const result = cleanResponseData(sseData);
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(2);
    expect(result[0].choices[0].delta.content).toBe('#');
  });
});
