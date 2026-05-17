# Errors

Command failures and integration errors.

---

## [ERR-20260510-001] npm_start_dist_entry

**Logged**: 2026-05-10T00:00:00+08:00
**Priority**: medium
**Status**: resolved
**Area**: config

### Summary
`npm start` failed because TypeScript emitted `server.js` under `dist/src/` instead of `dist/`.

### Error
```text
Error: Cannot find module '.../dist/server.js'
```

### Context
- Command attempted: `npm start`
- Existing `tsconfig.json` compiles source files while preserving the `src` directory under `dist`.
- `package.json` start script initially pointed to `dist/server.js`.

### Suggested Fix
Point the start script to `dist/src/server.js`, or adjust `tsconfig.json` with an explicit `rootDir` if the project later wants a flatter output layout.

### Metadata
- Reproducible: yes
- Related Files: package.json, tsconfig.json

### Resolution
- **Resolved**: 2026-05-10T00:00:00+08:00
- **Notes**: Updated package.json start script to use dist/src/server.js.

---

## [ERR-20260510-002] static_public_path

**Logged**: 2026-05-10T00:00:00+08:00
**Priority**: medium
**Status**: resolved
**Area**: backend

### Summary
Static file serving returned 404 because the compiled runtime path resolved to `dist/public`.

### Error
```text
GET / returned HTTP 404 instead of public/index.html.
```

### Context
- `__dirname` changes from `src` under ts-node to `dist/src` after `tsc` compilation.
- `path.resolve(__dirname, '..', 'public')` points to different directories between dev and compiled runs.

### Suggested Fix
Use `path.resolve(process.cwd(), 'public')` for this project because scripts run from the project root.

### Metadata
- Reproducible: yes
- Related Files: src/server.ts

### Resolution
- **Resolved**: 2026-05-10T00:00:00+08:00
- **Notes**: Updated `publicDir` to use `process.cwd()`.

---
## [ERR-20260510-001] api_endpoint_curl_validation

**Logged**: 2026-05-10T00:00:00+08:00
**Priority**: low
**Status**: pending
**Area**: backend

### Summary
Attempted to validate `/api/inspect` with `curl | python3 -m json.tool`, but the response was empty/non-JSON because the local service was not confirmed running.

---

## [ERR-20260512-001] executor_test_dns_policy

**Logged**: 2026-05-12T00:00:00+08:00
**Priority**: medium
**Status**: pending
**Area**: tests

### Summary
`executor.test.ts` failed after adding outbound URL DNS validation because the mocked host `api.example.com` was resolved before Nock could intercept the HTTP request.

### Error
```text
Expected successful mocked request, but URL policy returned: 目标主机无法解析，已阻止出站请求。
```

### Context
- Command attempted: `npm test -- --runInBand tests/executor.test.ts`
- The new SSRF guard validates DNS before `axios` executes the mocked request.
- Tests using Nock still need hostnames that resolve locally or test-specific policy injection.

### Suggested Fix
Use resolvable fixture hosts in executor tests, or add explicit test seams for URL policy validation instead of relying on unresolved mock domains.

### Metadata
- Reproducible: yes
- Related Files: src/security/urlPolicy.ts, src/executor.ts, tests/executor.test.ts

### Error
```text
Expecting value: line 1 column 1 (char 0)
```

### Context
- Command attempted: POST `http://localhost:3000/api/inspect` then pipe to `python3 -m json.tool`.
- The API implementation had already passed TypeScript build and Jest tests.

### Suggested Fix
Before piping to JSON tools, first ensure `npm run dev` is running and check raw HTTP status/body with `curl -i`.

### Metadata
- Reproducible: yes
- Related Files: src/server.ts

---

## [ERR-20260510-001] python-command-not-found

**Logged**: 2026-05-10T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: infra

### Summary
Attempted to run `python` on macOS environment, but only `python3` is expected to be available.

### Error
```text
(eval):1: command not found: python
```

### Context
- Command attempted to post-process `public/styles.css` to reduce line count.
- Environment: macOS project shell.

### Suggested Fix
Use `python3` or POSIX tools such as `perl` for local text processing.

### Metadata
- Reproducible: yes
- Related Files: public/styles.css

### Resolution
- **Resolved**: 2026-05-10T00:00:00+08:00
- **Notes**: Switched to `python3` for subsequent text-processing commands.

---
## [ERR-20260510-002] open_preview_aborted

**Logged**: 2026-05-10T00:00:00+08:00
**Priority**: low
**Status**: pending
**Area**: frontend

### Summary
OpenPreview reported `net::ERR_ABORTED` while the local Express service was running and `curl -I /` returned 200 OK.

### Error
```text
net::ERR_ABORTED http://localhost:3000/
```

### Context
- Attempted to open `http://localhost:3000/` through OpenPreview.
- Verified server command remained running.
- Verified `curl -I http://localhost:3000/` returned `HTTP/1.1 200 OK`.

### Suggested Fix
Treat this as preview tool/browser interruption when HTTP checks pass; provide the manual localhost URL to the user.

### Metadata
- Reproducible: unknown
- Related Files: public/index.html, src/server.ts

---
## [ERR-20260510-003] inspect_validation_pipe

**Logged**: 2026-05-10T00:00:00+08:00
**Priority**: low
**Status**: pending
**Area**: backend

### Summary
A combined `curl | python3` command with multiple heredocs fed an HTML response into Python and produced a syntax error during `/api/inspect` validation.

### Error
```text
SyntaxError: invalid syntax
```

### Context
- Attempted to pipe `/api/inspect` response directly into an inline Python parser while also passing JSON via heredoc.
- The command structure was ambiguous and unreliable for endpoint validation.

### Suggested Fix
Save the response to a temporary JSON file first, inspect HTTP status, then parse the file with Python.

### Metadata
- Reproducible: yes
- Related Files: public/app.js, public/formatGuide.js

---
## [ERR-20260511-001] browser_use_missing

**Logged**: 2026-05-11T09:17:35+08:00
**Priority**: low
**Status**: pending
**Area**: frontend

### Summary
`browser-use` CLI is not installed in the local environment, so browser UI automation could not be used for visual validation.

### Error
```text
command not found: browser-use
```

### Context
- Attempted to run `browser-use doctor` before UI validation.
- Local Express service was healthy and returned `HTTP/1.1 200 OK` for `/`.

### Suggested Fix
Use HTTP/API validation as fallback, or install/configure `browser-use` before visual browser automation.

### Metadata
- Reproducible: yes
- Related Files: public/app.js, public/formatGuide.js

---
## [ERR-20260511-001] npm_run_build

**Logged**: 2026-05-11T15:40:00+08:00
**Priority**: medium
**Status**: resolved
**Area**: backend

### Summary
`historyStore.ts` 树扫描结果包含 `null`，TypeScript 未能自动收窄为 `HistoryNode[]`。

### Error
```text
Type '(... | null)[]' is not assignable to type 'HistoryNode[]'.
```

### Context
- Command: `npm run build`
- File: `src/historyStore.ts`
- Cause: `Promise.all(...map())` 返回联合类型数组，后续类型谓词不够精确。

### Suggested Fix
显式声明 `Array<HistoryNode | null>`，并使用 `node !== null` 类型谓词过滤。

### Metadata
- Reproducible: yes
- Related Files: src/historyStore.ts

### Resolution
- **Resolved**: 2026-05-11T15:40:00+08:00
- **Notes**: 已添加显式数组类型并修正类型谓词。

---
## [ERR-20260511-002] stale_dev_server

**Logged**: 2026-05-11T15:43:00+08:00
**Priority**: medium
**Status**: resolved
**Area**: backend

### Summary
新增 `/api/history/tree` 后接口仍返回 404，因为 3000 端口运行的是旧 dev 服务进程。

### Error
```text
Cannot GET /api/history/tree
```

### Context
- Command: `curl http://localhost:3000/api/history/tree`
- Existing process: `node` listening on port 3000
- Cause: 修改 `server.ts` 后未重启 `npm run dev`。

### Suggested Fix
用 `lsof -i :3000 -P -n` 定位旧进程，停止后重新运行 `npm run dev`。

### Metadata
- Reproducible: yes
- Related Files: src/server.ts

### Resolution
- **Resolved**: 2026-05-11T15:43:00+08:00
- **Notes**: 已 kill 旧进程并重启 dev 服务。

---
## [ERR-20260511-003] browser_use_missing

**Logged**: 2026-05-11T18:20:00+08:00
**Priority**: medium
**Status**: pending
**Area**: tests

### Summary
用户要求实际刷新浏览器验证侧边栏，`browser-use doctor` 失败，因为本机未安装 `browser-use` 命令。

### Error
```text
(eval):1: command not found: browser-use
```

### Context
- Command: `browser-use doctor`
- Environment: macOS local development server on port 3000
- Impact: 无法使用 browser-use CLI 做浏览器点击和右键自动化。

### Suggested Fix
安装并配置 `browser-use`，或使用 macOS Chrome AppleScript/页面内 JS 性能脚本作为替代验证方式。

### Metadata
- Reproducible: yes
- Related Files: public/sidebar.js, public/sidebar.css

---
## [ERR-20260511-004] chrome_applescript_javascript_disabled

**Logged**: 2026-05-11T18:24:00+08:00
**Priority**: low
**Status**: pending
**Area**: tests

### Summary
Chrome 已打开并刷新页面，但 AppleScript 执行页面 JavaScript 被 Chrome 设置禁用。

### Error
```text
通过 AppleScript 执行 JavaScript 的功能已关闭。
```

### Context
- Operation: `execute active tab of front window javascript ...`
- Impact: 不能从当前用户 Chrome 窗口直接执行页面内性能检测脚本。

### Suggested Fix
在 Chrome 菜单“查看 > 开发者 > 允许 Apple 事件中的 JavaScript”开启权限，或使用独立 Chrome 调试实例和 Chrome DevTools Protocol 验证。

### Metadata
- Reproducible: yes
- Related Files: public/sidebar.js, public/sidebar.css

---
## [ERR-20260511-005] stale_dev_server_after_backend_change

**Logged**: 2026-05-11T19:10:00+08:00
**Priority**: medium
**Status**: pending
**Area**: backend

### Summary
修改 `requestAnalyzer.ts` 后直接调用本地 `/api/inspect`，返回结果没有新增 `highlight` / `fixSuggestion` 字段。

### Error
```text
AssertionError: expected at least one issue with highlight and fixSuggestion
```

### Context
- Command: Python urllib request to `http://localhost:3000/api/inspect`
- Likely Cause: 3000 端口仍运行旧 `ts-node src/server.ts` 进程，未加载最新后端代码。
- Related Files: `src/requestAnalyzer.ts`, `src/server.ts`

### Suggested Fix
后端 TypeScript 文件变更后先重启 `npm run dev`，再验证接口；或用 `ts-node` 直接调用模块做逻辑验证。

### Metadata
- Reproducible: yes
- Related Files: src/requestAnalyzer.ts, public/formatGuide.js

---
