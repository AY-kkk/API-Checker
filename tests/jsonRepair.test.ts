import { fixJsonString } from '../src/utils/jsonRepair';

describe('JSON Repair Utility', () => {
  it('should fix truncated JSON', () => {
    const broken = '{"model": "ep-20260507", "messages": [{"role": "user"';
    const result = fixJsonString(broken);
    expect(result.isValid).toBe(false);
    expect(result.fixedJson).toBe('{"model":"ep-20260507","messages":[{"role":"user"}]}');
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });

  it('should return valid JSON as is', () => {
    const valid = '{"hello": "world"}';
    const result = fixJsonString(valid);
    expect(result.isValid).toBe(true);
    expect(result.fixedJson).toBe(valid);
    expect(result.diagnostics.length).toBe(0);
  });
});
