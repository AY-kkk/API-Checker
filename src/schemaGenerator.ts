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
