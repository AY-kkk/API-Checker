# 自动化 API 走查工具 - 模块 1 实施计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现一个健壮的解析器，能够接收可能破损的 cURL 命令，自动修复截断的 JSON payload，并输出标准的请求对象与修复后的 cURL 字符串。

**Architecture:** 
采用 TypeScript 编写独立的工具库。
利用 `yargs-parser` 模拟命令行参数解析提取 URL、Method、Headers 和 Body 数据。
利用 `jsonrepair` 库处理截断/语法错误的 JSON payload。
最后将修复后的数据结构序列化回标准的 cURL 命令。

**Tech Stack:** Node.js, TypeScript, Jest (用于 TDD), `jsonrepair` (用于 JSON 自动补全)。

---

### Task 1: 初始化项目结构与依赖

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `jest.config.js`

**Step 1: 初始化项目并安装依赖**
Run: `npm init -y`
Run: `npm install typescript ts-node jest @types/jest ts-jest jsonrepair yargs-parser @types/yargs-parser --save-dev`

**Step 2: 配置 TypeScript 和 Jest**
创建基础的 `tsconfig.json` 和 `jest.config.js`，确保测试环境可以运行 TypeScript 代码。

**Step 3: Commit**
```bash
git add package.json package-lock.json tsconfig.json jest.config.js
git commit -m "chore: init typescript and jest project"
```

---

### Task 2: 编写 JSON 修复工具 (JSON Repair Utility)

**Files:**
- Create: `src/utils/jsonRepair.ts`
- Create: `tests/jsonRepair.test.ts`

**Step 1: Write the failing test**
```typescript
import { fixJsonString } from '../src/utils/jsonRepair';

describe('JSON Repair Utility', () => {
  it('should fix truncated JSON', () => {
    const broken = '{"model": "ep-20260507", "messages": [{"role": "user"';
    const result = fixJsonString(broken);
    expect(result.isValid).toBe(false);
    expect(result.fixedJson).toBe('{"model":"ep-20260507","messages":[{"role":"user"}]}');
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });
});
```

**Step 2: Run test to verify it fails**
Run: `npx jest tests/jsonRepair.test.ts`
Expected: FAIL (module not found)

**Step 3: Write minimal implementation**
在 `src/utils/jsonRepair.ts` 中引入 `jsonrepair`，封装逻辑，捕捉修复前后的差异，记录诊断信息。

**Step 4: Run test to verify it passes**
Run: `npx jest tests/jsonRepair.test.ts`
Expected: PASS

**Step 5: Commit**
```bash
git add src/utils/jsonRepair.ts tests/jsonRepair.test.ts
git commit -m "feat: implement JSON repair utility using jsonrepair"
```

---

### Task 3: 编写 cURL 词法解析器 (cURL Parser)

**Files:**
- Create: `src/parser.ts`
- Create: `tests/parser.test.ts`

**Step 1: Write the failing test**
```typescript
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
```

**Step 2: Run test to verify it fails**
Run: `npx jest tests/parser.test.ts`
Expected: FAIL (module not found)

**Step 3: Write minimal implementation**
在 `src/parser.ts` 中：
1. 使用正则清理命令中的换行符和反斜杠 `\`。
2. 将命令拆分为数组，使用 `yargs-parser` 提取 `-X`, `-H`, `-d`/`--data`。
3. 提取 Header 和 Method。
4. 如果有 Body 数据，传递给 `fixJsonString` 进行修复。
5. 将修复后的信息拼装回标准的 cURL 字符串并返回 `ParseResult`。

**Step 4: Run test to verify it passes**
Run: `npx jest tests/parser.test.ts`
Expected: PASS

**Step 5: Commit**
```bash
git add src/parser.ts tests/parser.test.ts
git commit -m "feat: implement curl parser and integrate json repair"
```

---

### Task 4: 处理用户提供的复杂残缺用例

**Files:**
- Modify: `tests/parser.test.ts`

**Step 1: Write the failing test**
添加用户在 `fix_task_hyper3d.sh` 16-27 行中提供的那种复杂的、带有换行和深度截断数组的 payload 作为测试用例。

**Step 2: Run test to verify it fails**
Run: `npx jest tests/parser.test.ts`
Expected: FAIL (由于引号截断或多行解析问题)

**Step 3: Write minimal implementation**
修改 `src/parser.ts` 的预处理逻辑，确保多行残缺字符串能够被正确传入 `yargs-parser`，同时保证修复后的结果单双引号转义合法。

**Step 4: Run test to verify it passes**
Run: `npx jest tests/parser.test.ts`
Expected: PASS

**Step 5: Commit**
```bash
git add src/parser.ts tests/parser.test.ts
git commit -m "fix: handle complex multi-line truncated curl inputs"
```
