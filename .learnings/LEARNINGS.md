# Learnings

Corrections, insights, and knowledge gaps captured during development.

**Categories**: correction | insight | knowledge_gap | best_practice

---
## [LRN-20260511-001] correction

**Logged**: 2026-05-11T11:44:37+08:00
**Priority**: medium
**Status**: resolved
**Area**: frontend

### Summary
用户反馈侧边栏在前端界面不可见，静态检查通过不代表真实预览可见。

### Details
此前只验证了 HTML 包含 DOM 和静态资源 200，但未充分考虑用户可能通过预览工具或直接打开文件导致绝对路径资源加载不稳，也未让侧边栏在视觉上足够明显。

### Suggested Action
前端可见性问题需要同时检查实际页面返回内容、资源路径、样式层叠和视觉兜底；本次将静态资源改为相对路径，并强化侧边栏宽度、背景、阴影和拖拽条显示。

### Metadata
- Source: user_feedback
- Related Files: public/index.html, public/sidebar.css
- Tags: sidebar, static-assets, visual-regression

### Resolution
- **Resolved**: 2026-05-11T11:44:37+08:00
- **Notes**: 改为相对资源路径并增强侧边栏显式样式，构建和测试通过。

---
## [LRN-20260511-002] correction

**Logged**: 2026-05-11T15:02:33+08:00
**Priority**: high
**Status**: pending
**Area**: frontend

### Summary
侧边栏仅显示 DOM 不等于功能可交互，必须接入主应用事件和直观左键操作。

### Details
用户反馈侧边栏虽然生成，但无法真正点击模块交互；检查发现 sidebar.js 主要依赖右键菜单和自定义事件，但 app.js 尚未派发 analyze/inspect 完成事件，也未监听 request-loaded，导致请求案例自动保存和点击加载链路未闭环。

### Suggested Action
补齐 app.js 与 sidebar.js 的事件联动；为树节点增加左键默认操作；简化日志筛选 UI，避免无用的年月日输入占用空间。

### Metadata
- Source: user_feedback
- Related Files: public/app.js, public/sidebar.js, public/index.html, public/sidebar.css
- Tags: sidebar, interaction, event-wiring, ux

---
## [LRN-20260511-003] best_practice

**Logged**: 2026-05-11T17:52:00+08:00
**Priority**: medium
**Status**: resolved
**Area**: frontend

### Summary
侧边栏树形列表右键菜单应使用事件委托和菜单按钮复用，避免节点多时卡顿。

### Details
用户反馈右键菜单有卡顿。原实现为每个树节点绑定 click/dblclick/contextmenu，并在右键时递归查找节点、重建菜单 DOM。改为容器事件委托、path -> node 映射、复用菜单按钮和 requestAnimationFrame 显示菜单后，减少了事件监听数量和右键时同步 DOM 创建。

### Suggested Action
树形列表或表格中的上下文菜单优先采用事件委托、索引映射和菜单 DOM 复用；避免在高频交互中递归查找和重建 DOM。

### Metadata
- Source: user_feedback
- Related Files: public/sidebar.js, public/sidebar.css
- Tags: performance, context-menu, event-delegation

### Resolution
- **Resolved**: 2026-05-11T17:52:00+08:00
- **Notes**: 已完成 sidebar.js/sidebar.css 优化并通过构建测试。

---
