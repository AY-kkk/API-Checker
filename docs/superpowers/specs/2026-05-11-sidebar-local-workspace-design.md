# 左侧侧边栏本地工作区设计文档

## 1. 背景与目标

当前 API 走查工具已经支持粘贴 cURL、参数走查、真实请求执行、Schema 推导、错误反馈和会话密钥脱敏。下一步需要在系统左侧新增一个功能完善的侧边栏，用于管理项目文件夹、保存请求案例、记录操作日志，并支持本地导入导出。

本设计采用纯前端本地工作区方案：使用 `localStorage` 保存侧边栏数据，但继续严格禁止保存真实密钥、Token 或会话密钥。密钥仍只存在当前页面内存中，侧边栏仅保存脱敏后的请求、响应、备注、日志和文件夹结构。

## 2. 设计目标

- 在页面左侧新增可调整宽度的侧边栏，宽度范围为 `200px` 到 `400px`。
- 使用树形结构展示分层级项目文件夹和请求案例。
- 支持文件夹的新建、重命名、删除、移动和拖拽整理。
- 自动保存每次“开始分析”的 HTTP 请求记录，包含请求 URL、方法、Headers、参数、响应数据和备注。
- 自动记录系统操作日志和请求执行日志，支持按时间范围和关键词筛选。
- 支持搜索项目、文件夹和请求案例。
- 使用 JSON 格式导出/导入全部本地数据。
- 自动定期备份本地数据，并展示存储空间使用情况。

## 3. 非目标

- 不引入后端数据库，不做跨设备同步。
- 不实现多用户权限、团队协作或审计流。
- 不保存真实密钥、真实 Bearer Token 或前端会话密钥。
- 不在第一版实现复杂版本回滚 UI，只保留备份列表和导出能力。
- 不引入第三方 UI 库或状态管理库。

## 4. 技术方案

### 4.1 推荐方案

采用“独立前端模块 + `localStorage` 持久化”的方案。

新增文件：

- `public/sidebarStorage.js`：本地数据读写、迁移、备份、导入导出、存储空间估算。
- `public/sidebar.js`：树形渲染、右键菜单、拖拽、搜索、日志筛选、备注编辑。
- `public/sidebar.css`：侧边栏布局、树、右键菜单、日志面板、拖拽态样式。

修改文件：

- `public/index.html`：新增左侧侧边栏容器，引入 `sidebar.css`、`sidebarStorage.js` 和 `sidebar.js`。
- `public/app.js`：在“参数走查”和“完整分析”关键节点派发自定义事件，不直接操作侧边栏内部状态。
- `public/styles.css`：只做主布局适配，避免侧边栏样式污染主工作台。

### 4.2 模块边界

侧边栏模块通过浏览器自定义事件与现有分析模块通信：

- `api-checker:inspect-completed`：参数走查完成，用于写操作日志。
- `api-checker:analyze-completed`：请求执行完成，用于自动保存请求案例和执行日志。
- `api-checker:request-loaded`：用户从侧边栏加载请求案例，用于填充主输入框。

现有 `app.js` 不直接读写 `localStorage`，只负责发事件和响应“加载请求”的事件。这样可以降低耦合，避免主逻辑继续膨胀。

## 5. 页面布局设计

### 5.1 桌面端

页面由外层 `app-layout` 组成：

```text
+----------------------+-----------------------------------+
| 左侧 Sidebar          | 右侧现有 API 走查工作台            |
| 200px - 400px         | hero + 输入面板 + 结果面板         |
| 可拖动调整宽度        |                                   |
+----------------------+-----------------------------------+
```

### 5.2 移动端

- 宽度小于 `900px` 时，侧边栏默认折叠为顶部按钮。
- 点击“项目库”按钮打开抽屉式侧边栏。
- 拖拽宽度功能在移动端禁用。

### 5.3 侧边栏结构

```text
项目库
[搜索项目或请求...]

[+ 新建文件夹] [导入] [导出]

树形结构
- 默认项目
  - POST /api/v3/responses
  - GET /todos/1
- Gen2 测试
  - 回调接口

日志
[关键词] [开始时间] [结束时间]
- 09:21 request_execute ...
- 09:20 folder_create ...

存储状态
已使用 128KB / 建议上限 4MB
最近备份：09:20
```

## 6. 数据结构设计

### 6.1 根数据结构

`localStorage` Key：`apiCheckerWorkspaceV1`

```json
{
  "version": 1,
  "sidebarWidth": 280,
  "activeFolderId": "folder_default",
  "folders": [],
  "requests": [],
  "logs": [],
  "backups": [],
  "updatedAt": "2026-05-11T09:00:00.000Z"
}
```

### 6.2 文件夹结构

```json
{
  "id": "folder_abc123",
  "parentId": null,
  "name": "默认项目",
  "createdAt": "2026-05-11T09:00:00.000Z",
  "updatedAt": "2026-05-11T09:00:00.000Z"
}
```

规则：

- `parentId: null` 表示根层级文件夹。
- 删除文件夹时默认二次确认。
- 删除父文件夹会同时删除其子文件夹和请求案例。
- 移动文件夹时禁止移动到自身或自身子孙节点下。

### 6.3 请求案例结构

```json
{
  "id": "request_abc123",
  "folderId": "folder_default",
  "name": "POST /api/v3/responses",
  "method": "POST",
  "url": "https://ark.cn-beijing.volces.com/api/v3/responses",
  "headers": {
    "Authorization": "Bearer {{API_KEY}}",
    "Content-Type": "application/json"
  },
  "body": {
    "model": "demo",
    "messages": []
  },
  "curl": "curl -X POST ... Bearer {{API_KEY}} ...",
  "response": {
    "statusCode": 200,
    "durationMs": 1234,
    "headers": {},
    "schema": {},
    "assertions": []
  },
  "note": "",
  "createdAt": "2026-05-11T09:00:00.000Z",
  "updatedAt": "2026-05-11T09:00:00.000Z"
}
```

安全规则：

- 保存前必须调用脱敏函数。
- `Authorization: Bearer <真实密钥>` 必须替换为 `Authorization: Bearer {{API_KEY}}`。
- 任意字段中出现的真实会话密钥必须替换为 `{{API_KEY}}`。
- 日志中也不能出现真实密钥。

### 6.4 日志结构

```json
{
  "id": "log_abc123",
  "timestamp": "2026-05-11T09:00:00.000Z",
  "type": "request_execute",
  "detail": "执行 POST https://example.com，状态码 200，耗时 1234ms",
  "requestId": "request_abc123"
}
```

日志类型：

- `folder_create`
- `folder_rename`
- `folder_delete`
- `folder_move`
- `request_save`
- `request_load`
- `request_delete`
- `request_move`
- `request_note_update`
- `request_execute`
- `inspect_execute`
- `data_import`
- `data_export`
- `backup_create`
- `storage_error`

### 6.5 备份结构

```json
{
  "id": "backup_abc123",
  "createdAt": "2026-05-11T09:00:00.000Z",
  "reason": "auto",
  "snapshot": {}
}
```

备份策略：

- 每 5 分钟最多自动备份一次。
- 只保留最近 10 份备份。
- 导入数据前自动创建一份 `reason: "before_import"` 的备份。

## 7. 功能设计

### 7.1 文件夹管理

入口：

- 顶部“新建文件夹”按钮。
- 文件夹右键菜单中的“新建子文件夹”。

能力：

- 创建根文件夹。
- 创建子文件夹。
- 重命名文件夹。
- 删除文件夹。
- 移动文件夹到其他文件夹。
- 拖拽文件夹调整父子关系。

错误处理：

- 文件夹名为空时阻止保存。
- 同一父级下重名时提示，但不强制禁止。
- 移动到自身或子孙节点时阻止，并记录 `storage_error` 日志。

### 7.2 请求案例存储

自动保存触发：

- 用户点击“开始分析”。
- `/api/analyze` 返回后，无论执行成功或失败，都保存一条请求案例。
- 如果无法解析 URL，则保存到“未分类”文件夹。

保存字段：

- 请求 URL。
- HTTP 方法。
- Headers。
- Body 参数。
- 修复后的 cURL。
- 执行状态码、耗时、响应 Headers、响应 Schema、断言建议、响应数据。
- 用户备注。

手动备注：

- 请求右键菜单提供“编辑备注”。
- 支持纯文本备注。
- 备注保存后更新 `updatedAt` 并记录 `request_note_update` 日志。

加载请求：

- 请求右键菜单提供“加载到输入框”。
- 加载后填充主页面的 cURL 输入框。
- 不自动执行请求。

### 7.3 日志记录

自动记录：

- 文件夹操作。
- 请求保存、加载、删除、移动。
- 参数走查执行。
- 真实请求执行。
- 导入导出。
- 自动备份。
- 存储错误。

筛选：

- 关键词筛选：匹配 `type` 和 `detail`。
- 时间范围筛选：开始时间和结束时间。
- 默认显示最近 100 条。

### 7.4 搜索

搜索范围：

- 文件夹名称。
- 请求名称。
- 请求 URL。
- 请求方法。
- 请求备注。

搜索行为：

- 输入关键词后实时过滤树。
- 保留匹配节点的祖先节点，避免层级丢失。
- 清空搜索后恢复完整树。

### 7.5 右键菜单

文件夹右键菜单：

- 新建子文件夹。
- 重命名。
- 删除。
- 移动到。
- 导出当前文件夹。

请求右键菜单：

- 加载到输入框。
- 编辑备注。
- 删除。
- 移动到。
- 复制 cURL。

空白区域右键菜单：

- 新建根文件夹。
- 导入数据。
- 导出全部。

### 7.6 拖拽整理

第一版支持：

- 拖拽请求到文件夹。
- 拖拽文件夹到其他文件夹。

限制：

- 不支持复杂排序持久化，第一版仅改变父级归属。
- 禁止文件夹移动到自身或子孙节点。

### 7.7 导入导出

导出：

- 导出全部工作区为 JSON 文件。
- 导出单个文件夹时包含子文件夹和请求案例。

导入：

- 支持导入完整工作区 JSON。
- 导入前校验 `version` 和基本字段类型。
- 导入前自动备份当前数据。
- 导入失败时不覆盖当前数据。

### 7.8 存储空间提示

展示：

- 当前 `localStorage` 数据大小。
- 建议上限：`4MB`。
- 使用率超过 `80%` 显示警告。
- 使用率超过 `95%` 禁止自动保存大型响应数据，只保存摘要和日志。

## 8. 与现有 app.js 的集成

### 8.1 新增事件：参数走查完成

触发位置：

- `runInspect()` 成功后。

事件：

```javascript
window.dispatchEvent(new CustomEvent("api-checker:inspect-completed", {
  detail: {
    curl,
    templateId: templateSelect.value,
    inspection
  }
}));
```

### 8.2 新增事件：完整分析完成

触发位置：

- `/api/analyze` 完成并脱敏后。

事件：

```javascript
window.dispatchEvent(new CustomEvent("api-checker:analyze-completed", {
  detail: {
    rawCurl,
    safeCurl: preparedCurl.curl,
    result: safeResult,
    inspection: inspectionResult
  }
}));
```

注意：

- `safeCurl` 在派发前必须脱敏。
- 如果本次使用了会话密钥，真实密钥不能出现在事件 detail 中。

### 8.3 新增事件：从侧边栏加载请求

侧边栏触发：

```javascript
window.dispatchEvent(new CustomEvent("api-checker:request-loaded", {
  detail: {
    curl,
    templateId
  }
}));
```

`app.js` 响应：

- 填充 `curlInput.value`。
- 设置 `templateSelect.value`。
- 更新字符数。
- 展示“已从项目库加载请求”的提示。

## 9. 存储安全设计

### 9.1 允许持久化的数据

- 文件夹名称。
- 脱敏后的 cURL。
- 请求 URL 和方法。
- 脱敏后的 Headers。
- 请求 Body。
- 响应状态、Schema、断言建议、响应数据。
- 用户备注。
- 操作日志。
- 自动备份。

### 9.2 禁止持久化的数据

- 用户输入的会话密钥。
- 真实 Bearer Token。
- 任何疑似 `api_key`、`access_token`、`secret` 字段的真实值。

### 9.3 脱敏规则

保存前对任意字符串执行：

- `Bearer <非空内容>` 替换为 `Bearer {{API_KEY}}`。
- `api_key: <值>` 替换为 `api_key: {{API_KEY}}`。
- `access_token: <值>` 替换为 `access_token: {{API_KEY}}`。
- `secret: <值>` 替换为 `secret: {{API_KEY}}`。

## 10. 错误处理

- `localStorage` 不可用：展示错误提示，侧边栏进入只读空状态。
- JSON 解析失败：导入失败并展示原因。
- 数据结构不合法：导入失败，不覆盖现有数据。
- 存储配额超限：记录 `storage_error` 日志，提示用户导出备份并清理历史请求。
- 删除操作：必须二次确认。
- 拖拽非法：回滚 UI 状态并展示提示。

## 11. 测试计划

### 11.1 手动测试

- 新建根文件夹。
- 新建子文件夹。
- 重命名文件夹。
- 删除文件夹。
- 移动文件夹。
- 拖拽请求到另一个文件夹。
- 执行一次真实请求后自动保存请求案例。
- 给请求案例添加备注。
- 从请求案例加载 cURL 到主输入框。
- 搜索文件夹和请求。
- 按关键词筛选日志。
- 按时间范围筛选日志。
- 导出全部 JSON。
- 导入 JSON。
- 验证真实密钥不会出现在导出的 JSON 中。

### 11.2 自动验证

- `node --check public/sidebarStorage.js`
- `node --check public/sidebar.js`
- `node --check public/app.js`
- `npm run build`
- `npm test -- --runInBand`
- `grep -R "localStorage" public/app.js` 应无结果，确保主分析逻辑不直接依赖存储。

## 12. 实施顺序

1. 创建 `sidebarStorage.js`，实现默认数据、读写、备份、导入导出、脱敏和空间估算。
2. 创建 `sidebar.js`，实现基础树渲染、新建文件夹、搜索和日志列表。
3. 修改 `index.html`，加入侧边栏 DOM 和脚本引用。
4. 创建 `sidebar.css`，完成布局、宽度调节和基础样式。
5. 在 `app.js` 中派发 `inspect` 和 `analyze` 事件，并监听 `request-loaded`。
6. 实现右键菜单、重命名、删除、移动和备注编辑。
7. 实现拖拽整理。
8. 实现导入、导出和自动备份。
9. 完成验证和回归测试。

## 13. 验收标准

- 左侧侧边栏可以在桌面端正常展示，宽度可在 `200px` 到 `400px` 之间调整。
- 可以创建多层级文件夹，并在树中展示。
- 可以重命名、删除、移动文件夹。
- 每次“开始分析”完成后自动保存请求案例。
- 请求案例包含 URL、方法、Headers、参数、响应数据和备注。
- 可以搜索文件夹和请求。
- 日志包含时间戳、操作类型和详细信息。
- 日志支持关键词和时间范围筛选。
- 可以导出和导入 JSON 数据。
- 自动备份最多保留 10 份。
- 存储空间使用情况可见。
- 导出的 JSON 不包含真实密钥或真实 Bearer Token。
- 所有新增和修改的单个文件不超过 500 行。
