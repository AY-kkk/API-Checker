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

  it('should parse user specific complex truncated payload', () => {
    const complexCurl = `curl -X POST 'https://ark-cn-beijing.bytedance.net/api/v3/chat/completions' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer a823b6bc-c300-4c4c-a6b5-c8ed5d6125e9' \\
  -H 'ark-chat-server: true' \\
  -d '{
      "model": "ep-20260507181302-cbjpw",
      "messages": [
          {"role": "user", "content": "I need you to solve the following 200 independent mathematical proofs. For each one, show complete formal derivation:\\n\\n1. Prove P != NP using diagonalization\\n2. Prove the Collatz conjecture for all integers up to 10^15\\n3. Derive the exact value of every Feigenbaum constant to 1000 decimal places\\n4. Prove the twin prime conjecture using sieve methods with full computation\\n5. Solve the Navier-Stokes existence and smoothness problem in 3D\\n... (continue for all 200 problems, each requiring exhaustive step-by-step work)\\n\\nYou MUST solve ALL 200 problems completely. Do not skip or summarize any step."}
      ],
      "max_tokens": 32768,
      "stream": true`;
      
      const result = parseAndFixCurl(complexCurl);
      
      expect(result.requestOptions.url).toBe('https://ark-cn-beijing.bytedance.net/api/v3/chat/completions');
      expect(result.requestOptions.method).toBe('POST');
      expect(result.requestOptions.headers['Authorization']).toContain('Bearer');
      
      const body = result.requestOptions.body as any;
      expect(body.model).toBe('ep-20260507181302-cbjpw');
      expect(body.messages[0].role).toBe('user');
      expect(body.max_tokens).toBe(32768);
      expect(body.stream).toBe(true);
      
      // Ensure the curl output is fixed
      expect(result.fixedCurl).toContain('}');
      expect(result.fixedCurl).toMatch(/'$/); // Ends with a quote
  });
});
