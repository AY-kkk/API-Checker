# Stage 3 to 6 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 完成 API Checker 剩余的整改工作，包括服务端数据脱敏、仓库文件治理、测试覆盖率补强以及前端臃肿代码拆分，全面提升项目的安全性和可维护性。

**Architecture:** 
1. 服务端新增 `redactor` 安全模块实现统一脱敏。
2. 梳理文件目录结构，配置 `.gitignore`。
3. 拆分 `server.ts` 以支持 `supertest` 集成测试。
4. 按职责分离 `app.js` 和 `sidebar.js`，实现前端模块化加载。

**Tech Stack:** TypeScript, Express, Jest, Supertest, Vanilla JS.

---

### Task 1: 阶段 3 - 敏感信息脱敏 (Server-Side Redaction)

**Files:**
- Create: `src/security/redactor.ts`
- Modify: `src/historyStore.ts`
- Modify: `src/server.ts`
- Test: `tests/historyRedaction.test.ts`
- Modify: `tests/parser.test.ts`

**Step 1: Write the failing test for redactor**
创建 `tests/historyRedaction.test.ts`，编写测试用例，验证 `Authorization: Bearer <token>`、`api_key`、`secret` 等字段被正确替换为 `{{API_KEY}}`。

**Step 2: Run test to verify it fails**
Run: `npm test -- --runInBand tests/historyRedaction.test.ts`
Expected: FAIL (模块不存在)

**Step 3: Write minimal implementation for redactor**
创建 `src/security/redactor.ts`，导出 `redactSensitiveValue(str)` 和 `redactObjectDeep(obj)` 函数。
使用正则替换 `Bearer <token>` 以及常见的敏感键值对。

**Step 4: Integrate redactor into history storage and server responses**
修改 `src/historyStore.ts`，在 `createMarkdownBlock` 函数序列化之前，调用 `redactObjectDeep` 对 request headers, body 和 response 进行脱敏。
修改 `src/server.ts`，在最外层 `catch` 块返回错误对象前，对其进行脱敏，避免泄露原始 stack 或包含 token 的 request 详情。

**Step 5: Clean up hardcoded tokens in existing tests**
修改 `tests/parser.test.ts`，将写死的真实形态 Token 替换为 `test-token-redacted` 或 `{{API_KEY}}`。

**Step 6: Run test to verify it passes**
Run: `npm test -- --runInBand tests/historyRedaction.test.ts tests/parser.test.ts`
Expected: PASS

**Step 7: Commit**
```bash
git add src/security/redactor.ts src/historyStore.ts src/server.ts tests/historyRedaction.test.ts tests/parser.test.ts
git commit -m "fix: redact sensitive data in history and errors"
```

---

### Task 2: 阶段 4 - 仓库污染治理 (Repository Cleanup)

**Files:**
- Create: `scripts/`
- Create: `tests/fixtures/`
- Modify: `README.md`

**Step 1: Create directories and move files**
创建 `scripts/` 和 `tests/fixtures/` 目录。
将有价值的测试用脚本（如 `test_api.js`, `test_command.sh`）移入 `scripts/`。
将需要保留的样本数据移入 `tests/fixtures/`。

**Step 2: Delete useless artifacts**
执行命令删除不需要的大文件和冗余脚本：
`rm -f *.obj *.mtl *.zip *_test.sh fix_task_*.sh final_*.sh hyper3d_*.sh rodin_*.sh chat_completions_403_test.sh check_format_*.sh byteplus_test.sh`

**Step 3: Update README.md**
修改 `README.md`，添加项目目录结构说明，明确 `/scripts`, `/data`, `/dist` 等目录的作用及无需提交的规则。

**Step 4: Verify working tree**
Run: `git status --short`
Expected: 无大文件、无 `.log`/`.tmp` 等残留，只包含源码变更。

**Step 5: Commit**
```bash
git add scripts/ tests/fixtures/ README.md
git add -u
git commit -m "chore: clean repository artifacts and reorganize directories"
```

---

### Task 3: 阶段 5 - 测试覆盖补强 (Test Coverage Enhancement)

**Files:**
- Create: `src/app.ts`
- Modify: `src/server.ts`
- Create: `tests/serverRoutes.test.ts`
- Modify: `package.json`

**Step 1: Install supertest**
Run: `npm install --save-dev supertest @types/supertest`

**Step 2: Refactor server entry point**
创建 `src/app.ts`，将 `src/server.ts` 中除 `app.listen(...)` 外的所有的 express 配置、中间件和路由注册逻辑移入。
在 `src/app.ts` 末尾导出 `export default app;`。
修改 `src/server.ts`，仅引入 `app` 并调用 `app.listen()`。

**Step 3: Write API integration tests**
创建 `tests/serverRoutes.test.ts`。
引入 `supertest` 和 `src/app.ts`。
编写针对 `/api/inspect`, `/api/analyze`, `/api/history/tree` 的测试用例（包括成功和失败场景）。

**Step 4: Update npm scripts**
修改 `package.json`，在 `scripts` 中添加：
- `"test:unit": "jest tests/!(serverRoutes|auth).test.ts"`
- `"test:integration": "jest tests/+(serverRoutes|auth).test.ts"`
- `"test:ci": "npm run build && jest --runInBand"`

**Step 5: Run test to verify it passes**
Run: `npm run test:ci`
Expected: PASS 并且成功通过编译和所有新旧测试。

**Step 6: Commit**
```bash
git add package.json package-lock.json src/app.ts src/server.ts tests/serverRoutes.test.ts
git commit -m "test: add integration tests and refactor server entry"
```

---

### Task 4: 阶段 6 - 前端文件拆分 (Frontend Modularization)

**Files:**
- Create: `public/js/apiClient.js`
- Create: `public/js/keyManager.js`
- Create: `public/js/resultRenderer.js`
- Create: `public/js/appController.js`
- Create: `public/js/historyApi.js`
- Create: `public/js/historyTree.js`
- Create: `public/js/contextMenu.js`
- Create: `public/js/historyController.js`
- Create: `public/css/base.css`
- Create: `public/css/layout.css`
- Create: `public/css/components.css`
- Modify: `public/index.html`
- Delete: `public/app.js`, `public/sidebar.js`, `public/styles.css`

**Step 1: Split CSS**
在 `public/css/` 目录下创建 `base.css` (重置与基础变量), `layout.css` (整体网格与容器), `components.css` (按钮/表单/卡片)。将原 `public/styles.css` 的内容分发进去。

**Step 2: Split app.js**
在 `public/js/` 目录下创建 `apiClient.js` (fetch 封装), `keyManager.js` (crypto 逻辑), `resultRenderer.js` (DOM 拼装), `appController.js` (事件绑定)。
将原 `app.js` 拆分解耦，使用全局对象或立即执行函数(IIFE)挂载模块。

**Step 3: Split sidebar.js**
在 `public/js/` 下创建 `historyApi.js`, `historyTree.js`, `contextMenu.js`, `historyController.js`，分发原 `sidebar.js` 的树渲染和 API 交互逻辑。

**Step 4: Update index.html**
修改 `<head>` 和 `<body>` 底部的引入路径，按依赖顺序加载拆分后的 js 和 css 文件。删除旧的引用。

**Step 5: Verify logic and file size**
Run: `find public/js public/css -type f -exec wc -l {} +`
Expected: 所有拆分后的单文件均小于 500 行。
Run: `node --check public/js/*.js`
Expected: 无语法错误。

**Step 6: Commit**
```bash
git add public/js/ public/css/ public/index.html
git rm public/app.js public/sidebar.js public/styles.css
git commit -m "refactor: split frontend monolith into modules"
```
