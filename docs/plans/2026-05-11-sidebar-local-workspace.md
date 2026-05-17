# Sidebar Local Workspace Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在现有 Web UI 左侧新增本地项目库侧边栏，支持文件夹管理、请求案例保存、日志、搜索、导入导出、自动备份和存储空间提示。

**Architecture:** 采用纯前端模块化架构，侧边栏独立拆分为 `sidebarStorage.js`、`sidebar.js` 和 `sidebar.css`。现有 `app.js` 只通过自定义事件与侧边栏通信，不直接读写 `localStorage`，确保主分析逻辑与本地工作区解耦。

**Tech Stack:** 原生 HTML/CSS/JavaScript、`localStorage`、DOM CustomEvent、HTML Drag and Drop API、现有 Node/TypeScript 构建与 Jest 测试。

---

## 前置约束

- 单个文件不超过 500 行。
- 不引入第三方依赖。
- 不保存真实密钥、真实 Bearer Token 或会话密钥。
- `public/app.js` 不直接调用 `localStorage`。
- 每个任务完成后至少运行相关语法检查。
- 最终必须运行：

```bash
node --check public/sidebarStorage.js
node --check public/sidebar.js
node --check public/app.js
npm run build
npm test -- --runInBand
wc -l public/*.js public/*.css public/*.html
grep -R "localStorage" public/app.js
```

---

## Task 1: 创建本地存储模块骨架

**Files:**
- Create: `public/sidebarStorage.js`

**Step 1: 创建 `sidebarStorage.js` 基础结构**

写入一个 IIFE 模块，暴露 `window.sidebarStorage`。

```javascript
(function attachSidebarStorage() {
  const STORAGE_KEY = "apiCheckerWorkspaceV1";
  const VERSION = 1;
  const DEFAULT_FOLDER_ID = "folder_default";
  const STORAGE_LIMIT_BYTES = 4 * 1024 * 1024;

  function nowIso() {
    return new Date().toISOString();
  }

  function createId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function createDefaultState() {
    const timestamp = nowIso();
    return {
      version: VERSION,
      sidebarWidth: 280,
      activeFolderId: DEFAULT_FOLDER_ID,
      folders: [{
        id: DEFAULT_FOLDER_ID,
        parentId: null,
        name: "默认项目",
        createdAt: timestamp,
        updatedAt: timestamp,
      }],
      requests: [],
      logs: [],
      backups: [],
      updatedAt: timestamp,
    };
  }

  window.sidebarStorage = {
    STORAGE_KEY,
    STORAGE_LIMIT_BYTES,
    createDefaultState,
    createId,
    nowIso,
  };
})();
```

**Step 2: 运行语法检查**

Run:

```bash
node --check public/sidebarStorage.js
```

Expected: 无输出，退出码为 `0`。

**Step 3: 检查文件行数**

Run:

```bash
wc -l public/sidebarStorage.js
```

Expected: 小于 `500` 行。

---

## Task 2: 实现读写、校验、脱敏与空间估算

**Files:**
- Modify: `public/sidebarStorage.js`

**Step 1: 增加本地存储可用性检查**

新增：

```javascript
function assertStorageAvailable() {
  const testKey = `${STORAGE_KEY}:test`;
  localStorage.setItem(testKey, "1");
  localStorage.removeItem(testKey);
}
```

**Step 2: 增加状态校验与加载**

新增：

```javascript
function normalizeState(input) {
  if (!input || typeof input !== "object") return createDefaultState();
  const fallback = createDefaultState();
  return {
    ...fallback,
    ...input,
    version: VERSION,
    folders: Array.isArray(input.folders) ? input.folders : fallback.folders,
    requests: Array.isArray(input.requests) ? input.requests : [],
    logs: Array.isArray(input.logs) ? input.logs : [],
    backups: Array.isArray(input.backups) ? input.backups : [],
  };
}

function loadState() {
  assertStorageAvailable();
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const initialState = createDefaultState();
    saveState(initialState);
    return initialState;
  }
  return normalizeState(JSON.parse(raw));
}

function saveState(state) {
  assertStorageAvailable();
  const nextState = { ...normalizeState(state), updatedAt: nowIso() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState, null, 2));
  return nextState;
}
```

**Step 3: 增加脱敏函数**

新增：

```javascript
function redactString(value) {
  if (typeof value !== "string") return value;
  return value
    .replace(/Bearer\s+([^\s'"]+)/gi, "Bearer {{API_KEY}}")
    .replace(/(api[_-]?key['"]?\s*[:=]\s*['"]?)([^'",\s]+)/gi, "$1{{API_KEY}}")
    .replace(/(access[_-]?token['"]?\s*[:=]\s*['"]?)([^'",\s]+)/gi, "$1{{API_KEY}}")
    .replace(/(secret['"]?\s*[:=]\s*['"]?)([^'",\s]+)/gi, "$1{{API_KEY}}");
}

function redactDeep(value) {
  if (typeof value === "string") return redactString(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactDeep(item)]));
}
```

**Step 4: 增加空间估算**

新增：

```javascript
function getUsageInfo(state) {
  const serialized = JSON.stringify(state || loadState());
  const bytes = new Blob([serialized]).size;
  const ratio = bytes / STORAGE_LIMIT_BYTES;
  return {
    bytes,
    limitBytes: STORAGE_LIMIT_BYTES,
    ratio,
    label: `${Math.ceil(bytes / 1024)}KB / ${Math.ceil(STORAGE_LIMIT_BYTES / 1024 / 1024)}MB`,
    level: ratio > 0.95 ? "danger" : ratio > 0.8 ? "warning" : "ok",
  };
}
```

**Step 5: 更新导出对象**

确保 `window.sidebarStorage` 包含：

```javascript
loadState,
saveState,
normalizeState,
redactDeep,
redactString,
getUsageInfo,
```

**Step 6: 运行验证**

Run:

```bash
node --check public/sidebarStorage.js
wc -l public/sidebarStorage.js
```

Expected: 语法通过，文件小于 `500` 行。

---

## Task 3: 实现存储业务操作

**Files:**
- Modify: `public/sidebarStorage.js`

**Step 1: 增加日志追加函数**

```javascript
function addLog(state, type, detail, requestId) {
  const log = {
    id: createId("log"),
    timestamp: nowIso(),
    type,
    detail: redactString(detail || ""),
    requestId: requestId || undefined,
  };
  return {
    ...state,
    logs: [log, ...state.logs].slice(0, 500),
  };
}
```

**Step 2: 增加文件夹操作**

实现：

- `createFolder(state, name, parentId)`
- `renameFolder(state, folderId, name)`
- `deleteFolder(state, folderId)`
- `moveFolder(state, folderId, parentId)`

关键规则：

- 文件夹名必须非空。
- 删除默认文件夹时阻止。
- 移动到自身或子孙节点时抛错。
- 删除文件夹时删除其子树和请求。

**Step 3: 增加请求操作**

实现：

- `saveRequestRecord(state, detail)`
- `deleteRequest(state, requestId)`
- `moveRequest(state, requestId, folderId)`
- `updateRequestNote(state, requestId, note)`

`saveRequestRecord` 的字段从 `detail.result.inspection.parse` 和 `detail.result.execution` 中提取；如果缺失则使用兜底值。

**Step 4: 增加导入导出与备份**

实现：

- `createBackup(state, reason)`
- `exportState(state)`
- `importState(jsonText, currentState)`

规则：

- 备份最多保留 `10` 份。
- 导入前创建 `before_import` 备份。
- 导入数据必须包含 `version/folders/requests/logs` 的基本结构。

**Step 5: 运行验证**

Run:

```bash
node --check public/sidebarStorage.js
wc -l public/sidebarStorage.js
```

Expected: 语法通过，文件小于 `500` 行。若超过 500 行，拆出 `public/sidebarDataOps.js`。

---

## Task 4: 创建侧边栏 DOM 与脚本引用

**Files:**
- Modify: `public/index.html`
- Create: `public/sidebar.css`

**Step 1: 引入侧边栏样式**

在 `<head>` 中现有 `styles.css` 后增加：

```html
<link rel="stylesheet" href="/sidebar.css" />
```

**Step 2: 包裹现有主内容**

将现有 `<main class="page-shell">...</main>` 放入：

```html
<div class="app-layout">
  <aside class="sidebar" id="workspaceSidebar" aria-label="项目库">
    ...
  </aside>
  <div class="sidebar-resizer" id="sidebarResizer" aria-hidden="true"></div>
  <main class="page-shell">
    ...
  </main>
</div>
```

**Step 3: 侧边栏内部结构**

添加：

```html
<div class="sidebar-header">
  <div>
    <h2>项目库</h2>
    <p id="storageStatus">读取中...</p>
  </div>
  <button class="sidebar-icon-btn" id="toggleSidebarButton" type="button">收起</button>
</div>
<input class="sidebar-search" id="sidebarSearchInput" placeholder="搜索项目或请求" />
<div class="sidebar-actions">
  <button id="newFolderButton" type="button">新建文件夹</button>
  <button id="importWorkspaceButton" type="button">导入</button>
  <button id="exportWorkspaceButton" type="button">导出</button>
  <input id="workspaceImportInput" type="file" accept="application/json" hidden />
</div>
<div class="sidebar-tree" id="sidebarTree"></div>
<section class="sidebar-logs">
  <h3>日志</h3>
  <input id="logKeywordInput" placeholder="关键词" />
  <div class="log-range">
    <input id="logStartInput" type="datetime-local" />
    <input id="logEndInput" type="datetime-local" />
  </div>
  <div id="logList"></div>
</section>
<div class="sidebar-context-menu" id="sidebarContextMenu" hidden></div>
```

**Step 4: 引入脚本**

在 `logger.js` 后、`app.js` 前加入：

```html
<script src="/sidebarStorage.js" defer></script>
<script src="/sidebar.js" defer></script>
```

**Step 5: 创建基础 `sidebar.css`**

先写最小样式，保证布局可见：

```css
.app-layout {
  display: grid;
  grid-template-columns: var(--sidebar-width, 280px) 6px minmax(0, 1fr);
  min-height: 100vh;
}
.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  overflow: auto;
  border-right: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.96);
}
.sidebar-resizer {
  cursor: col-resize;
  background: transparent;
}
```

**Step 6: 验证 HTML 和行数**

Run:

```bash
wc -l public/index.html public/sidebar.css
```

Expected: 每个文件小于 `500` 行。

---

## Task 5: 实现基础侧边栏渲染

**Files:**
- Create: `public/sidebar.js`

**Step 1: 创建模块骨架**

```javascript
(function attachSidebar() {
  const storage = window.sidebarStorage;
  const elements = {};
  let state = null;

  function qs(id) {
    return document.querySelector(id);
  }

  function bindElements() {
    elements.sidebar = qs("#workspaceSidebar");
    elements.tree = qs("#sidebarTree");
    elements.search = qs("#sidebarSearchInput");
    elements.storageStatus = qs("#storageStatus");
    elements.logList = qs("#logList");
  }

  function init() {
    bindElements();
    state = storage.loadState();
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
```

**Step 2: 实现渲染入口**

```javascript
function render() {
  renderTree();
  renderLogs();
  renderStorageStatus();
}
```

**Step 3: 实现树渲染**

按 `folders.parentId` 递归渲染文件夹；每个文件夹下渲染 `requests.folderId` 匹配的请求。

**Step 4: 实现日志渲染**

默认展示最近 `100` 条日志，时间使用本地格式。

**Step 5: 运行验证**

Run:

```bash
node --check public/sidebar.js
curl -I http://localhost:3000/sidebar.js
```

Expected: JS 语法通过，静态资源返回 `200 OK`。

---

## Task 6: 实现新建文件夹、搜索与宽度调整

**Files:**
- Modify: `public/sidebar.js`
- Modify: `public/sidebar.css`

**Step 1: 新建文件夹**

绑定 `#newFolderButton`：

```javascript
const name = prompt("请输入文件夹名称", "新项目");
if (!name || !name.trim()) return;
state = storage.createFolder(state, name.trim(), null);
persistAndRender();
```

**Step 2: 搜索树**

绑定 `#sidebarSearchInput` 的 `input` 事件，过滤文件夹和请求：

- 匹配文件夹名称。
- 匹配请求名称、URL、方法、备注。
- 保留匹配节点的祖先。

**Step 3: 宽度调整**

绑定 `#sidebarResizer` 的 `pointerdown/move/up`：

- 宽度最小 `200`。
- 宽度最大 `400`。
- 更新 CSS 变量 `--sidebar-width`。
- 保存到 `state.sidebarWidth`。

**Step 4: 移动端基础折叠**

`#toggleSidebarButton` 切换 `.sidebar-collapsed` 类。

**Step 5: 运行验证**

Run:

```bash
node --check public/sidebar.js
wc -l public/sidebar.js public/sidebar.css
```

Expected: 语法通过，单文件小于 `500` 行。

---

## Task 7: 接入 app.js 自定义事件

**Files:**
- Modify: `public/app.js`
- Modify: `public/sidebar.js`

**Step 1: 在参数走查成功后派发事件**

在 `runInspect()` 成功后、`renderInspection(inspection)` 后加入：

```javascript
window.dispatchEvent(new CustomEvent("api-checker:inspect-completed", {
  detail: {
    curl,
    templateId: templateSelect.value,
    inspection,
  },
}));
```

**Step 2: 在完整分析成功后派发事件**

在 `safeResult.__inspectResult = inspectionResult;` 后加入：

```javascript
window.dispatchEvent(new CustomEvent("api-checker:analyze-completed", {
  detail: {
    rawCurl,
    safeCurl: safeResult.parse?.fixedCurl || rawCurl,
    templateId: templateSelect.value,
    result: safeResult,
    inspection: inspectionResult,
  },
}));
```

**Step 3: 响应侧边栏加载请求事件**

在 `app.js` 底部增加：

```javascript
window.addEventListener("api-checker:request-loaded", (event) => {
  const { curl, templateId } = event.detail || {};
  if (typeof curl === "string") {
    curlInput.value = curl;
    curlInput.dispatchEvent(new Event("input"));
  }
  if (templateId && templateSelect.querySelector(`option[value="${templateId}"]`)) {
    templateSelect.value = templateId;
  }
  showMessage(infoMessage, "已从项目库加载请求。");
  curlInput.focus();
});
```

**Step 4: 侧边栏监听事件**

在 `sidebar.js` 中监听：

- `api-checker:inspect-completed`：追加 `inspect_execute` 日志。
- `api-checker:analyze-completed`：保存请求案例并追加 `request_execute` 日志。

**Step 5: 验证主文件未引入 localStorage**

Run:

```bash
node --check public/app.js
node --check public/sidebar.js
grep -R "localStorage" public/app.js || true
```

Expected: JS 语法通过；`app.js` 不包含 `localStorage`。

---

## Task 8: 实现右键菜单和备注编辑

**Files:**
- Modify: `public/sidebar.js`
- Modify: `public/sidebar.css`

**Step 1: 给树节点增加 data 属性**

文件夹节点：

```html
data-kind="folder" data-id="folder_xxx"
```

请求节点：

```html
data-kind="request" data-id="request_xxx"
```

**Step 2: 实现右键菜单**

监听 `contextmenu`，阻止默认菜单，根据 `data-kind` 渲染菜单项。

文件夹菜单：

- 新建子文件夹。
- 重命名。
- 删除。
- 移动到。
- 导出当前文件夹。

请求菜单：

- 加载到输入框。
- 编辑备注。
- 删除。
- 移动到。
- 复制 cURL。

**Step 3: 实现备注编辑**

使用 `prompt` 第一版实现：

```javascript
const note = prompt("请输入备注", request.note || "");
if (note !== null) {
  state = storage.updateRequestNote(state, request.id, note);
  persistAndRender();
}
```

**Step 4: 实现加载请求**

派发：

```javascript
window.dispatchEvent(new CustomEvent("api-checker:request-loaded", {
  detail: { curl: request.curl, templateId: request.templateId || "generic-http" },
}));
```

**Step 5: 验证**

Run:

```bash
node --check public/sidebar.js
wc -l public/sidebar.js public/sidebar.css
```

Expected: 语法通过，单文件小于 `500` 行。

---

## Task 9: 实现移动与拖拽整理

**Files:**
- Modify: `public/sidebar.js`
- Modify: `public/sidebar.css`

**Step 1: 实现“移动到...”**

第一版用 `prompt` 输入目标文件夹名称：

- 找到同名文件夹。
- 对文件夹调用 `moveFolder`。
- 对请求调用 `moveRequest`。
- 找不到目标时提示。

**Step 2: 实现拖拽属性**

树节点增加：

```javascript
node.draggable = true;
```

拖拽数据：

```javascript
event.dataTransfer.setData("text/plain", JSON.stringify({ kind, id }));
```

**Step 3: 实现 drop 到文件夹**

文件夹节点监听 `dragover/drop`：

- 请求 drop 到文件夹：`moveRequest`。
- 文件夹 drop 到文件夹：`moveFolder`。
- 非法移动显示提示并记录 `storage_error`。

**Step 4: 样式**

添加 `.drag-over` 高亮。

**Step 5: 验证**

Run:

```bash
node --check public/sidebar.js
wc -l public/sidebar.js public/sidebar.css
```

Expected: 语法通过，单文件小于 `500` 行。

---

## Task 10: 实现导入导出与自动备份

**Files:**
- Modify: `public/sidebar.js`
- Modify: `public/sidebarStorage.js`

**Step 1: 导出全部**

绑定 `#exportWorkspaceButton`：

- 调用 `storage.exportState(state)`。
- 创建 Blob。
- 创建下载链接。
- 文件名：`api-checker-workspace-YYYY-MM-DD.json`。
- 记录 `data_export` 日志。

**Step 2: 导入**

绑定 `#importWorkspaceButton` 点击隐藏 file input。

`#workspaceImportInput` change：

- 读取文件文本。
- 调用 `storage.importState(text, state)`。
- 保存并渲染。
- 记录 `data_import` 日志。

**Step 3: 自动备份**

在 `persistAndRender()` 中调用节流备份：

- 距离上次自动备份超过 5 分钟则 `createBackup(state, "auto")`。
- 最多保留 10 份。

**Step 4: 存储空间保护**

保存请求案例前检查 `getUsageInfo(state)`：

- `ratio > 0.95` 时，只保存响应摘要，避免写入过大响应。
- 记录 `storage_error` 日志。

**Step 5: 验证**

Run:

```bash
node --check public/sidebarStorage.js
node --check public/sidebar.js
```

Expected: 语法通过。

---

## Task 11: 完善日志筛选与存储状态

**Files:**
- Modify: `public/sidebar.js`
- Modify: `public/sidebar.css`

**Step 1: 绑定日志筛选输入**

监听：

- `#logKeywordInput`
- `#logStartInput`
- `#logEndInput`

任何变化都重新渲染日志。

**Step 2: 实现筛选逻辑**

规则：

- 关键词匹配 `type` 或 `detail`。
- 开始时间过滤 `timestamp >= start`。
- 结束时间过滤 `timestamp <= end`。
- 最多展示最近 100 条。

**Step 3: 存储状态**

`renderStorageStatus()` 展示：

- `已使用 ${usage.label}`。
- `warning/danger` 时追加提示。
- 最近备份时间。

**Step 4: 样式状态**

添加：

- `.storage-ok`
- `.storage-warning`
- `.storage-danger`

**Step 5: 验证**

Run:

```bash
node --check public/sidebar.js
wc -l public/sidebar.js public/sidebar.css
```

Expected: 语法通过，单文件小于 `500` 行。

---

## Task 12: 最终回归与手动验证

**Files:**
- No code changes expected.

**Step 1: 静态语法检查**

Run:

```bash
node --check public/sidebarStorage.js
node --check public/sidebar.js
node --check public/logger.js
node --check public/formatGuide.js
node --check public/app.js
```

Expected: 全部通过。

**Step 2: 构建与测试**

Run:

```bash
npm run build
npm test -- --runInBand
```

Expected: 构建通过；现有 Jest 测试全部通过。

**Step 3: 文件行数检查**

Run:

```bash
wc -l public/*.js public/*.css public/*.html
```

Expected: 每个文件小于 `500` 行。

**Step 4: 主逻辑存储隔离检查**

Run:

```bash
grep -R "localStorage" public/app.js || true
```

Expected: 无匹配。

**Step 5: 静态资源检查**

确保本地服务运行后：

```bash
curl -I http://localhost:3000/sidebarStorage.js
curl -I http://localhost:3000/sidebar.js
curl -I http://localhost:3000/sidebar.css
```

Expected: 均返回 `200 OK`。

**Step 6: 浏览器手动验证清单**

在 `http://localhost:3000/` 中验证：

- 侧边栏默认展示“默认项目”。
- 拖动侧边栏宽度，范围限制在 `200px-400px`。
- 新建根文件夹。
- 新建子文件夹。
- 重命名文件夹。
- 删除非默认文件夹。
- 执行一次“仅参数走查”，日志出现 `inspect_execute`。
- 执行一次“开始分析”，侧边栏自动新增请求案例。
- 右键请求，编辑备注。
- 右键请求，加载到输入框。
- 搜索请求 URL，可以定位请求。
- 日志关键词筛选可用。
- 导出 JSON 后检查不含真实 Bearer Token。
- 导入刚才导出的 JSON 后树结构恢复。

---

## 风险与回滚

- 如果 `sidebarStorage.js` 超过 500 行：拆分 `sidebarDataOps.js`，存储底层和业务操作分离。
- 如果 `sidebar.js` 超过 500 行：拆分 `sidebarTree.js`、`sidebarContextMenu.js`、`sidebarLogs.js`。
- 如果 `localStorage` 达到配额：只保存响应摘要，不保存大响应体，并提示用户导出清理。
- 如果移动端布局出现遮挡：第一版优先保证桌面端，移动端侧边栏改为默认折叠抽屉。

---

## 完成标准

- 设计文档中的核心需求全部可用。
- 新增模块独立，`app.js` 只通过事件集成。
- 本地导出 JSON 可读且不含真实密钥。
- 自动保存请求案例和日志正常。
- 构建、测试、语法检查全部通过。
- 单文件均小于 500 行。
