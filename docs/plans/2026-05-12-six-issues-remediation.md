# 六大问题针对性整改方案

**目标:** 针对当前 API Checker 项目的 6 个主要不足给出可执行整改方案，优先降低安全风险，再提升工程可维护性和测试可信度。

**范围:** SSRF、接口无认证、敏感 Token 泄露、仓库污染、测试薄弱、前端臃肿。

**优先级:** P0 立即修复安全问题，P1 完成工程治理，P2 做结构优化。

---

## 1. SSRF 服务端请求伪造风险

### 现状问题

- `/api/analyze` 接收用户提交的 cURL 后，会解析 URL 并通过 `executeRequest()` 发起真实网络请求。
- 当前只检查 URL 协议是否为 `http` 或 `https`，没有拦截内网地址、本机地址、链路本地地址和危险重定向。
- 一旦服务部署到公司网络或云环境，攻击者可以诱导服务端访问元数据服务、内网管理端口或本机服务。

### 修复目标

- 后端只允许访问明确可信的外部目标。
- 默认拒绝内网、本机、链路本地、保留地址和可疑重定向。
- 所有拒绝行为返回明确错误，不发起真实请求。

### 实施方案

1. 新增 `src/security/urlPolicy.ts`，集中实现 URL 安全策略。
2. 在 `executeRequest()` 之前调用 `validateOutboundUrl(url)`。
3. 拒绝以下目标：
   - `localhost`、`127.0.0.0/8`、`::1`。
   - `10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`。
   - `169.254.0.0/16` 和云厂商元数据地址。
   - 非 `http`、`https` 协议。
4. DNS 解析后再判断 IP 地址段，避免域名绕过。
5. 配置 `axios` 禁止或限制重定向，重定向后的 URL 也必须重新校验。
6. 引入环境变量 `ALLOW_OUTBOUND_HOSTS`，仅在需要时配置域名白名单。
7. 为 SSRF 拦截新增单元测试和接口级测试。

### 验证方式

- `http://127.0.0.1:3000` 应被拒绝。
- `http://169.254.169.254/latest/meta-data` 应被拒绝。
- 指向私网 IP 的域名应在 DNS 解析后被拒绝。
- 白名单内的公开域名应正常请求。

---

## 2. API 无认证与权限控制

### 现状问题

- Express 服务只启用了 `cors()`、JSON 解析和静态资源，没有认证中间件。
- `/api/analyze`、`/api/inspect`、`/api/history/*` 均可直接访问。
- 默认 CORS 配置过宽，浏览器侧跨源调用门槛过低。

### 修复目标

- 所有敏感接口必须经过认证。
- 本地开发保持低成本，生产环境必须显式配置访问密钥。
- CORS 只允许可信来源。

### 实施方案

1. 新增 `src/middleware/auth.ts`，校验 `Authorization: Bearer <token>`。
2. 从环境变量 `API_CHECKER_AUTH_TOKEN` 读取服务端访问令牌，禁止硬编码。
3. 对以下接口启用认证：
   - `POST /api/analyze`
   - `POST /api/inspect`
   - `GET/POST/PATCH/DELETE /api/history/*`
4. 静态资源可继续公开，但页面调用 API 时需要携带认证头。
5. 新增 `src/config.ts`，统一读取和校验环境变量。
6. 将 CORS 改为按 `ALLOWED_ORIGINS` 白名单放行。
7. 增加基础限流，防止请求执行接口被刷爆。

### 验证方式

- 未携带 Token 访问 `/api/analyze` 返回 `401`。
- 携带错误 Token 返回 `403`。
- 携带正确 Token 可以访问。
- 非白名单 Origin 的跨源请求被拒绝。

---

## 3. 敏感 Token 泄露

### 现状问题

- 测试文件中存在真实形态的 `Authorization: Bearer ...`。
- 请求历史 Markdown 会保存请求头、请求体和响应体，服务端没有统一脱敏。
- 前端只在使用 `{{API_KEY}}` 占位符时做替换，无法覆盖用户粘贴真实密钥的场景。

### 修复目标

- 任何持久化内容、日志、测试样例都不得出现真实密钥。
- 脱敏能力必须放在服务端，不能只依赖前端自觉。
- 历史数据保留调试价值，但隐藏敏感值。

### 实施方案

1. 新增 `src/security/redactor.ts`，提供 `redactSensitiveValue()` 和 `redactObjectDeep()`。
2. 脱敏规则覆盖：
   - `Authorization`、`api_key`、`access_token`、`secret`、`token`。
   - `Bearer <value>` 替换为 `Bearer {{API_KEY}}`。
   - URL Query 中的 `key`、`token`、`secret`。
3. 在 `historyStore.createMarkdownBlock()` 写入前统一脱敏。
4. 在 `server.ts` 错误响应中避免返回原始错误堆栈和敏感头。
5. 将测试中的真实形态 Token 改为明显假的占位符，例如 `test-token-redacted`。
6. 清理已落盘的历史文件，替换历史中的真实密钥。
7. 在 `.gitignore` 中忽略 `data/request-history/`，避免本地历史被提交。

### 验证方式

- 保存历史后，Markdown 中不应出现真实 Bearer 值。
- 任何日志中不应出现原始 Token。
- 对包含密钥的 URL、Header、Body 做脱敏单元测试。
- 用 `grep` 扫描仓库，不应命中真实密钥模式。

---

## 4. 仓库污染

### 现状问题

- 根目录混有临时 `.sh` 脚本、`.obj` 模型文件、`.zip` 压缩包、`dist/`、`data/`、`node_modules/` 等内容。
- 未发现 `.gitignore`，导致生成物和本地数据容易进入版本控制。
- 项目根目录承担了源码、测试资产、临时产物、下载文件等多种职责。

### 修复目标

- 仓库只保留源码、测试、文档和必要配置。
- 生成物、本地数据、大文件和临时脚本默认不进入版本控制。
- 需要保留的样例资产移动到明确目录。

### 实施方案

1. 新增 `.gitignore`，至少包含：
   - `node_modules/`
   - `dist/`
   - `.DS_Store`
   - `data/request-history/`
   - `*.obj`
   - `*.mtl`
   - `*.zip`
   - `*.log`
   - `.env`
2. 将仍有价值的脚本移动到 `scripts/`，并按用途重命名。
3. 将测试样例数据移动到 `tests/fixtures/`。
4. 删除无业务价值的下载产物和临时文件。
5. 为大文件制定规则：需要长期保存则使用对象存储或 Git LFS，不直接塞进普通仓库。
6. 在 `README.md` 补充目录说明。

### 验证方式

- `git status --short` 不再出现生成物和本地历史。
- `npm run build` 后 `dist/` 不应出现在未跟踪变更中。
- 新增请求历史后 `data/request-history/` 不应出现在未跟踪变更中。

---

## 5. 测试覆盖薄弱

### 现状问题

- 当前测试可以通过，但只有少量单元测试。
- 没有覆盖服务端 API 路由、认证、SSRF 拦截、历史脱敏、CORS 和前端关键交互。
- `server.ts` 直接 `app.listen()`，不利于集成测试复用。

### 修复目标

- 对安全边界建立自动化测试。
- 对核心业务链路建立接口级回归测试。
- 测试失败时能直接暴露风险，而不是只证明简单函数能跑。

### 实施方案

1. 拆分服务启动逻辑：
   - `src/app.ts` 导出 Express `app`。
   - `src/server.ts` 只负责读取端口并启动监听。
2. 引入 `supertest` 做 API 集成测试。
3. 新增测试文件：
   - `tests/auth.test.ts`
   - `tests/ssrfProtection.test.ts`
   - `tests/historyRedaction.test.ts`
   - `tests/serverRoutes.test.ts`
4. 保留 `nock` 用于外部请求模拟，禁止测试访问真实网络。
5. 将敏感样例统一放入 `tests/fixtures/`。
6. 在 `package.json` 增加：
   - `test:unit`
   - `test:integration`
   - `test:ci`
7. CI 或本地交付前至少运行 `npm run build && npm test -- --runInBand`。

### 验证方式

- 未认证请求的测试必须失败在 `401/403`。
- 私网 URL 请求必须被拦截，且 `nock` 不应收到请求。
- 历史保存测试确认 Token 被替换为 `{{API_KEY}}`。
- 路由测试覆盖成功、失败、非法输入和边界输入。

---

## 6. 前端文件臃肿

### 现状问题

- `public/app.js`、`public/sidebar.js`、`public/styles.css` 均接近 500 行。
- `app.js` 同时承担 DOM 渲染、请求、密钥处理、脱敏、事件派发等职责。
- `sidebar.js` 同时承担历史 API、树渲染、右键菜单、保存、导出和 SSE 连接。
- 文件继续膨胀后，修改一个功能很容易误伤另一个功能。

### 修复目标

- 单个文件控制在 500 行以内。
- 按职责拆分模块，降低改动影响面。
- 不额外引入大型前端框架，优先基于现有原生 JavaScript 改造。

### 实施方案

1. 将 `public/app.js` 拆分为：
   - `public/js/apiClient.js`：封装 `fetch` 和错误处理。
   - `public/js/keyManager.js`：处理会话密钥、加密和清理。
   - `public/js/resultRenderer.js`：渲染检查结果和分析结果。
   - `public/js/appController.js`：绑定事件并编排流程。
2. 将 `public/sidebar.js` 拆分为：
   - `public/js/historyApi.js`：历史接口调用。
   - `public/js/historyTree.js`：树渲染与选择状态。
   - `public/js/contextMenu.js`：右键菜单。
   - `public/js/historyController.js`：保存、导出和 SSE 连接。
3. 将 `styles.css` 拆分为：
   - `base.css`
   - `layout.css`
   - `components.css`
   - `sidebar.css`
4. 所有拆分先保持行为不变，不顺手重构 UI。
5. 为模块提供简单边界注释，说明输入输出。
6. 在 `index.html` 中按依赖顺序加载脚本。

### 验证方式

- 拆分后每个文件低于 500 行。
- `node --check public/js/*.js` 通过。
- 手动验证填充示例、参数走查、完整分析、复制结果、历史保存、打开历史、导出 Markdown。

---

## 推荐实施顺序

### 阶段 1：先止血

1. 加 SSRF 防护。
2. 加 API 认证和 CORS 白名单。
3. 加服务端统一脱敏。
4. 清理已落盘的敏感历史。

### 阶段 2：让项目像个项目

1. 新增 `.gitignore`。
2. 清理根目录临时产物。
3. 整理脚本和样例文件。
4. 补充目录说明。

### 阶段 3：让质量可持续

1. 拆分 `app.ts` 和 `server.ts`。
2. 增加安全与接口集成测试。
3. 拆分前端大文件。
4. 固化验证命令到 `package.json`。

---

## 验收清单

- [ ] 内网、本机、云元数据 URL 被后端拒绝。
- [ ] 所有 `/api/*` 敏感接口需要认证。
- [ ] CORS 只允许配置的可信来源。
- [ ] 历史文件和日志不保存真实 Token。
- [ ] 仓库存在 `.gitignore` 且生成物不再污染工作区。
- [ ] 新增安全测试覆盖 SSRF、认证和脱敏。
- [ ] 前端拆分后单文件均小于 500 行。
- [ ] `npm run build` 通过。
- [ ] `npm test -- --runInBand` 通过。

---

## 风险与取舍

- SSRF 防护会拦截部分本地调试请求，可以通过开发环境白名单解决，但不应默认放开。
- API 认证会增加前端调用复杂度，但这是从 Demo 走向可用工具的最低门槛。
- 服务端脱敏可能误伤部分正常字段，应优先保护密钥，必要时提供字段级配置。
- 前端拆分不应一次性引入 React 或 Vue，当前项目规模优先选择低风险模块化拆分。

