import { cleanResponseData } from './utils/responseCleaner';

export interface SchemaNode {
  type: string;
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
}

export function generateSchema(data: any): SchemaNode {
  if (data === null) {
    return { type: 'null' };
  }

  if (Array.isArray(data)) {
    const node: SchemaNode = { type: 'array' };
    if (data.length > 0) {
      // Simplification: we only look at the first item to determine the array type
      node.items = generateSchema(data[0]);
    }
    return node;
  }

  if (typeof data === 'object') {
    const properties: Record<string, SchemaNode> = {};
    for (const key of Object.keys(data)) {
      properties[key] = generateSchema(data[key]);
    }
    return {
      type: 'object',
      properties,
    };
  }

  return { type: typeof data };
}

function walkSchemaToAssertions(schema: SchemaNode, path: string, assertions: string[]) {
  assertions.push(`expect(${path}).toBeType("${schema.type}");`);

  if (schema.type === 'object' && schema.properties) {
    for (const [key, childSchema] of Object.entries(schema.properties)) {
      const childPath = /^[a-zA-Z_$][0-9a-zA-Z_$]*$/.test(key) 
        ? `${path}.${key}` 
        : `${path}["${key}"]`;
      walkSchemaToAssertions(childSchema, childPath, assertions);
    }
  }

  if (schema.type === 'array' && schema.items) {
    assertions.push(`expect(${path}[0]).toBeType("${schema.items.type}");`);
  }
}

export function generateAssertions(rawData: any, prefix = 'response'): string[] {
  const cleanedData = cleanResponseData(rawData);
  // If the cleaned data is an array (e.g. from SSE), we base the assertions on the first item
  const dataToAnalyze = Array.isArray(cleanedData) && cleanedData.length > 0 && prefix === 'response' 
    ? cleanedData[0] 
    : cleanedData;

  const schema = generateSchema(dataToAnalyze);
  const assertions: string[] = [];
  
  if (schema.type === 'object' && schema.properties) {
    for (const [key, childSchema] of Object.entries(schema.properties)) {
      const childPath = /^[a-zA-Z_$][0-9a-zA-Z_$]*$/.test(key) 
        ? `${prefix}.${key}` 
        : `${prefix}["${key}"]`;
      walkSchemaToAssertions(childSchema, childPath, assertions);
    }
  } else {
    walkSchemaToAssertions(schema, prefix, assertions);
  }

  return assertions;
}

export function analyzeResponse(rawData: any) {
  const cleanedData = cleanResponseData(rawData);
  const schema = generateSchema(cleanedData);
  const assertions = generateAssertions(rawData);

  return {
    cleanedData,
    schema,
    assertions,
  };
}
