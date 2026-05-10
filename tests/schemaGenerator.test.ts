import { generateSchema, generateAssertions } from '../src/schemaGenerator';

describe('Schema Generator', () => {
  it('should derive schema from a complex object', () => {
    const data = {
      id: 123,
      name: "Alice",
      isActive: true,
      tags: ["admin", "user"],
      details: {
        score: 99.5
      },
      nullField: null
    };

    const schema = generateSchema(data);
    
    expect(schema.type).toBe('object');
    expect(schema.properties?.id.type).toBe('number');
    expect(schema.properties?.name.type).toBe('string');
    expect(schema.properties?.isActive.type).toBe('boolean');
    expect(schema.properties?.tags.type).toBe('array');
    expect(schema.properties?.tags.items?.type).toBe('string');
    expect(schema.properties?.details.type).toBe('object');
    expect(schema.properties?.details.properties?.score.type).toBe('number');
    expect(schema.properties?.nullField.type).toBe('null');
  });
});

describe('Assertion Generator', () => {
  it('should generate basic assertions from schema', () => {
    const data = {
      status: "success",
      code: 200,
      data: {
        items: []
      }
    };

    const assertions = generateAssertions(data);
    
    expect(assertions).toContain('expect(response.status).toBeType("string");');
    expect(assertions).toContain('expect(response.code).toBeType("number");');
    expect(assertions).toContain('expect(response.data).toBeType("object");');
    expect(assertions).toContain('expect(response.data.items).toBeType("array");');
  });
});
