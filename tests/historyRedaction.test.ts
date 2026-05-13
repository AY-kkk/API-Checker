import { redactSensitiveValue, redactObjectDeep } from '../src/security/redactor';

describe('Redactor', () => {
  it('should redact Bearer tokens in strings', () => {
    const input = 'Authorization: Bearer my-secret-token-12345';
    const output = redactSensitiveValue(input);
    expect(output).toBe('Authorization: Bearer {{API_KEY}}');
  });

  it('should redact sensitive keys in strings', () => {
    const input = 'api_key=sk-1234567890';
    const output = redactSensitiveValue(input);
    expect(output).toBe('api_key={{API_KEY}}');
  });

  it('should redact sensitive values in objects deeply', () => {
    const obj = {
      headers: {
        Authorization: 'Bearer secret-token',
        Accept: 'application/json'
      },
      data: {
        api_key: 'sk-abcdef',
        normal_field: 'value'
      }
    };
    
    const redacted = redactObjectDeep(obj);
    
    expect(redacted.headers.Authorization).toBe('Bearer {{API_KEY}}');
    expect(redacted.headers.Accept).toBe('application/json');
    expect(redacted.data.api_key).toBe('{{API_KEY}}');
    expect(redacted.data.normal_field).toBe('value');
    
    // Ensure original object is not mutated
    expect(obj.headers.Authorization).toBe('Bearer secret-token');
  });
  
  it('should handle null and primitive types in deep redaction', () => {
    expect(redactObjectDeep(null)).toBeNull();
    expect(redactObjectDeep('test')).toBe('test');
    expect(redactObjectDeep(123)).toBe(123);
  });
});
