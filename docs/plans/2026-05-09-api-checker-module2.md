# 自动化 API 走查工具 - 模块 2 实施计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现一个请求探测引擎，接收标准化的请求参数，发起真实 HTTP 请求，并捕获完整的响应上下文（状态码、耗时、Headers、响应体）。

**Architecture:** 
基于 `axios` 封装一个 `executeRequest` 函数。
在请求前后打点记录时间差，捕获成功响应或网络异常，将所有的结果封装成统一的 `ExecutionResult` 接口返回，保证上层调用者不会因为网络抛错而中断。

**Tech Stack:** Node.js, TypeScript, Jest, `axios` (HTTP 客户端), `nock` (用于 Mock HTTP 请求进行测试)。

---

### Task 1: 安装依赖并定义类型接口

**Files:**
- Create: `src/executor.ts`

**Step 1: Write the failing test**
N/A (This is a setup task)

**Step 2: Run test to verify it fails**
N/A

**Step 3: Write minimal implementation**
安装 `axios` 和测试用的 `nock`：
Run: `npm install axios`
Run: `npm install nock @types/nock --save-dev`

在 `src/executor.ts` 中定义 `ExecutionResult` 和引入 axios：
```typescript
import axios, { AxiosRequestConfig, Method } from 'axios';

export interface ExecutionResult {
  success: boolean;
  statusCode: number;
  durationMs: number;
  headers: Record<string, string>;
  data: any;
  error?: string;
}
```

**Step 4: Run test to verify it passes**
Run: `npx tsc --noEmit`
Expected: 编译通过。

**Step 5: Commit**
```bash
git add package.json package-lock.json src/executor.ts
git commit -m "chore: install axios and define ExecutionResult interface"
```

---

### Task 2: 实现核心请求执行逻辑 (Success Case)

**Files:**
- Modify: `src/executor.ts`
- Create: `tests/executor.test.ts`

**Step 1: Write the failing test**
```typescript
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
```

**Step 2: Run test to verify it fails**
Run: `npx jest tests/executor.test.ts`
Expected: FAIL (executeRequest is not defined)

**Step 3: Write minimal implementation**
在 `src/executor.ts` 中实现 `executeRequest`：
1. 记录 startTime。
2. 构造 axios config 并发起请求。
3. 记录 endTime 计算耗时。
4. 返回构造好的 `ExecutionResult`。

**Step 4: Run test to verify it passes**
Run: `npx jest tests/executor.test.ts`
Expected: PASS

**Step 5: Commit**
```bash
git add src/executor.ts tests/executor.test.ts
git commit -m "feat: implement successful request execution logic"
```

---

### Task 3: 处理网络异常与非 2xx 状态码 (Error Handling)

**Files:**
- Modify: `src/executor.ts`
- Modify: `tests/executor.test.ts`

**Step 1: Write the failing test**
在 `tests/executor.test.ts` 中增加测试用例：
```typescript
  it('should capture 404 responses without throwing', async () => {
    nock('https://api.example.com')
      .post('/data')
      .reply(404, { error: 'Not Found' });

    const result = await executeRequest({
      url: 'https://api.example.com/data',
      method: 'POST',
      headers: {},
      body: { test: true }
    });

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(404);
    expect(result.data).toEqual({ error: 'Not Found' });
  });

  it('should handle network errors gracefully', async () => {
    nock('https://api.example.com')
      .get('/timeout')
      .replyWithError('Network timeout');

    const result = await executeRequest({
      url: 'https://api.example.com/timeout',
      method: 'GET',
      headers: {}
    });

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(0);
    expect(result.error).toContain('Network timeout');
  });
```

**Step 2: Run test to verify it fails**
Run: `npx jest tests/executor.test.ts`
Expected: FAIL (axios 遇到 404 会抛出错误，未被捕获并转为 ExecutionResult)

**Step 3: Write minimal implementation**
在 `src/executor.ts` 中用 `try/catch` 包裹 axios 调用。
1. 在 catch 块中，检查 `error.response` (存在则说明是 HTTP 错误如 404，仍需记录响应体)。
2. 检查 `error.request` (存在则说明请求发出但无响应，如网络断开)。
3. 保证返回结构一致。

**Step 4: Run test to verify it passes**
Run: `npx jest tests/executor.test.ts`
Expected: PASS

**Step 5: Commit**
```bash
git add src/executor.ts tests/executor.test.ts
git commit -m "feat: handle non-2xx status codes and network errors"
```
