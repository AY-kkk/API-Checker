# 自动化 API 走查工具 - 模块 3 实施计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现一个响应格式生成器，能够将真实的 HTTP 响应（包括普通的 JSON 以及大模型常见的 SSE 流式数据）转化为树状的 JSON Schema，并提供用于测试的断言推荐。

**Architecture:** 
1. **数据清洗器**: 如果返回的数据是字符串且含有 `data: ` 前缀（典型的 SSE 流），提取出完整的 JSON 对象列表。
2. **Schema 推导器**: 递归遍历清洗后的 JSON 数据，推导每个字段的类型（`string`, `number`, `boolean`, `array`, `object`）。
3. **断言生成器**: 根据推导出的 Schema，为根节点和核心字段生成常见的断言代码（如基于 `chai` / `jest` / `postman` 格式的断言推荐）。

**Tech Stack:** Node.js, TypeScript, Jest.

---

### Task 1: 编写 SSE 数据清洗与 JSON 提取逻辑

**Files:**
- Create: `src/utils/responseCleaner.ts`
- Create: `tests/responseCleaner.test.ts`

**Step 1: Write the failing test**
```typescript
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
```

**Step 2: Run test to verify it fails**
Run: `npx jest tests/responseCleaner.test.ts`
Expected: FAIL (module not found)

**Step 3: Write minimal implementation**
在 `src/utils/responseCleaner.ts` 中：
1. 检查输入是否为 string。如果不是，直接返回。
2. 尝试 `JSON.parse`。成功则返回解析后的对象。
3. 尝试按行分割，过滤出以 `data: ` 开头的行。
4. 去除 `data: ` 前缀并尝试解析每一行，如果是 `[DONE]` 等特殊标记则跳过。
5. 将成功解析的 JSON 对象收集到数组中返回。如果收集不到，返回原始字符串。

**Step 4: Run test to verify it passes**
Run: `npx jest tests/responseCleaner.test.ts`
Expected: PASS

**Step 5: Commit**
```bash
git add src/utils/responseCleaner.ts tests/responseCleaner.test.ts
git commit -m "feat: implement response cleaner for plain JSON and SSE streams"
```

---

### Task 2: 编写递归 Schema 推导器

**Files:**
- Create: `src/schemaGenerator.ts`
- Create: `tests/schemaGenerator.test.ts`

**Step 1: Write the failing test**
```typescript
import { generateSchema } from '../src/schemaGenerator';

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
```

**Step 2: Run test to verify it fails**
Run: `npx jest tests/schemaGenerator.test.ts`
Expected: FAIL (module not found)

**Step 3: Write minimal implementation**
在 `src/schemaGenerator.ts` 中：
1. 定义 `SchemaNode` 接口（type, properties?, items?）。
2. 实现 `generateSchema(data: any): SchemaNode` 函数。
3. 判断基本类型：`typeof data`。
4. 判断 null：`data === null`。
5. 判断数组：`Array.isArray(data)`，如果数组有元素，推导 `items` 为第一个元素的类型。
6. 判断对象：递归推导 `Object.keys` 中的每个字段到 `properties` 中。

**Step 4: Run test to verify it passes**
Run: `npx jest tests/schemaGenerator.test.ts`
Expected: PASS

**Step 5: Commit**
```bash
git add src/schemaGenerator.ts tests/schemaGenerator.test.ts
git commit -m "feat: implement recursive JSON schema generator"
```

---

### Task 3: 编写断言推荐生成器并整合模块 3

**Files:**
- Modify: `src/schemaGenerator.ts`
- Modify: `tests/schemaGenerator.test.ts`

**Step 1: Write the failing test**
```typescript
import { generateAssertions } from '../src/schemaGenerator';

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
```

**Step 2: Run test to verify it fails**
Run: `npx jest tests/schemaGenerator.test.ts`
Expected: FAIL (generateAssertions is not defined)

**Step 3: Write minimal implementation**
在 `src/schemaGenerator.ts` 中：
1. 暴露 `generateAssertions(data: any, prefix = 'response'): string[]` 函数。
2. 首先调用 `cleanResponseData` 清洗输入，然后调用 `generateSchema` 获取 schema 树。
3. 编写一个辅助函数 `walkSchemaToAssertions(schema: SchemaNode, path: string): string[]`。
4. 遍历 schema，如果是基本类型，生成形如 `expect(${path}).toBeType("${schema.type}");` 的字符串。
5. 针对数组和对象做递归拼接。
6. 暴露一个整体的高层 API `analyzeResponse(rawData: any)` 供外部使用，返回清洗后的 JSON、Schema 和 断言数组。

**Step 4: Run test to verify it passes**
Run: `npx jest tests/schemaGenerator.test.ts`
Expected: PASS

**Step 5: Commit**
```bash
git add src/schemaGenerator.ts tests/schemaGenerator.test.ts
git commit -m "feat: implement assertion recommendation generator and integrate module 3"
```
