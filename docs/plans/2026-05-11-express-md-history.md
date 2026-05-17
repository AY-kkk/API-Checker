# Express Markdown History Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在现有 Express 后端中实现本地 `.md` 请求历史保存接口，并让浏览器侧边栏验证文件夹、文档保存、搜索、打开、复制和导出交互。

**Architecture:** 后端新增 `historyStore` 文件系统模块，负责安全路径校验、原子写入、文件树扫描和 Markdown 文档生成。`server.ts` 暴露 `/api/history/*` 接口，前端 `sidebar.js` 改为通过接口读取“请求历史”树，并在 `api-checker:analyze-completed` 后自动保存 Markdown 文档。

**Tech Stack:** Express、Node.js `fs/promises`、浏览器 Fetch API、现有 HTML/CSS/JavaScript。

---

### Task 1: 后端 Markdown 历史模块

**Files:**
- Create: `src/historyStore.ts`

**Steps:**
1. 定义历史根目录 `data/request-history`。
2. 实现安全路径解析，禁止 `..`、绝对路径和非法文件名。
3. 实现文件夹创建、重命名、删除、树扫描、文档读取。
4. 实现 `saveMarkdownRecord()`，按 `[时间戳]_[方法]_[端点摘要].md` 命名。
5. 使用临时文件写入再 `rename` 的方式保证原子性。

### Task 2: Express 接口接入

**Files:**
- Modify: `src/server.ts`

**Steps:**
1. 引入 `historyStore`。
2. 增加 `GET /api/history/tree`。
3. 增加 `POST /api/history/folders`。
4. 增加 `PATCH /api/history/folders`。
5. 增加 `DELETE /api/history/folders`。
6. 增加 `POST /api/history/save`。
7. 增加 `GET /api/history/document`。
8. 增加 `GET /api/history/events`，使用 Server-Sent Events 提供文件变更通知。

### Task 3: 前端侧边栏改造

**Files:**
- Modify: `public/index.html`
- Modify: `public/sidebar.js`
- Modify: `public/sidebar.css`

**Steps:**
1. 移除日志 DOM，改成“请求历史”树。
2. 侧边栏初始化时调用 `/api/history/tree`。
3. 文件夹右键支持新建、重命名、删除。
4. 文档双击调用 `/api/history/document` 并在页面内打开查看。
5. 文档右键支持复制内容、导出 Markdown。
6. 监听 `/api/history/events`，文件变化时自动刷新树。

### Task 4: 主应用保存联动

**Files:**
- Modify: `public/app.js`

**Steps:**
1. 分析完成后继续派发 `api-checker:analyze-completed`。
2. 侧边栏收到事件后调用 `/api/history/save`。
3. 保存成功后刷新历史树并提示用户。

### Task 5: 验证

**Commands:**
- `node --check public/sidebar.js && node --check public/app.js`
- `npm run build`
- `npm test -- --runInBand`
- `curl -s http://localhost:3000/api/history/tree`
- 通过浏览器执行一次分析，确认 `data/request-history` 下生成 `.md` 文档。
