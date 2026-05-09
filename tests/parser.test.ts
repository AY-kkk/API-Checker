import { parseAndFixCurl } from '../src/parser';

describe('cURL Parser', () => {
  it('should parse and fix a broken curl command', () => {
    const rawCurl = `curl -X POST 'https://api.example.com' -H 'Content-Type: application/json' -d '{"hello": "world"`;
    const result = parseAndFixCurl(rawCurl);
    
    expect(result.requestOptions.url).toBe('https://api.example.com');
    expect(result.requestOptions.method).toBe('POST');
    expect(result.requestOptions.body).toEqual({ hello: "world" });
    expect(result.fixedCurl).toContain("-d '{\"hello\":\"world\"}'");
  });
});
