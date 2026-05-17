# API Checker (API 走查分析器)

API Checker 是一个强大的本地 API 测试与诊断工具。它允许开发者通过输入标准的 cURL 命令，对 HTTP 接口进行深入的参数走查、安全执行和响应分析。

本项目采用轻量级的原生前端架构搭配健壮的 Node.js 后端，提供了不亚于现代 SPA（单页应用）的丝滑交互体验和极致的安全防护。

## ✨ 核心特性

### 🛡️ 极致的安全防护
- **内存级密钥管理**：基于 Web Crypto API 实现的浏览器内存级加密存储，`{{API_KEY}}` 占位符仅在发包前瞬间替换，绝不落盘。
- **服务端防 SSRF**：内置严格的 URL 策略引擎，彻底阻断对 `localhost`、`127.0.0.1` 及所有内网网段的请求伪造探测。
- **深层数据脱敏**：响应结果与历史记录在落盘 Markdown 前，会自动进行深度脱敏，防止 Token 和敏感密钥泄露到本地文件。
- **API 接口认证**：支持配置访问令牌和限流策略，即使部署在云端也能拒绝恶意调用。

### 💻 现代化的原生 UI
- **模块化原生前端**：告别臃肿，零依赖（无 React/Vue）实现了极致加载速度。
- **平滑动画与路由**：侧边栏搭载基于 CSS Grid 的原生丝滑折叠动画，并深度集成了 History API，支持 URL 路由同步和浏览器前进/后退。
- **响应式模态框**：基于 HTML5 `<dialog>` 的轻量级模态框，提供新建/重命名等交互与实时表单验证。

### 📂 智能的请求管理
- **Markdown 历史库**：所有执行过的请求不仅在左侧侧边树中展示，还会自动生成精美的 Markdown 文档保存在本地。
- **无限级文件夹**：支持右键菜单、自由创建多级文件夹来管理你的 API 项目，自动高亮并记住你的浏览位置。

## 🚀 快速开始

### 环境要求
- Node.js 18+
- npm 9+

### 安装与运行

```bash
# 1. 克隆并安装依赖
npm install

# 2. 编译 TypeScript
npm run build

# 3. 启动服务 (默认运行在 http://localhost:3000)
npm start
```

启动后，在浏览器打开 `http://localhost:3000` 即可开始使用。

## 🧪 测试与质量保证

本项目拥有极高的测试覆盖率，支持从纯业务逻辑的单元测试到路由级别的 E2E 集成测试：

```bash
# 运行纯单元测试
npm run test:unit

# 运行 API 路由集成测试
npm run test:integration

# 运行 CI 级别的全量检查（包含编译）
npm run test:ci
```

## 📁 目录结构

```text
.
├── public/                # 纯原生前端静态资源
│   ├── css/               # 拆分后的模块化 CSS
│   └── js/                # 拆分后的模块化 Vanilla JS
├── src/                   # Node.js 后端源码 (TypeScript)
│   ├── security/          # SSRF 防护与数据脱敏模块
│   ├── middleware/        # 鉴权与限流中间件
│   ├── executor.ts        # Axios 请求执行器
│   └── historyStore.ts    # Markdown 文件系统驱动
├── tests/                 # Jest 测试套件
├── data/request-history/  # (自动生成) API 请求的 Markdown 历史存档
└── scripts/               # 实用脚本
```

## 🤝 贡献指南

1. 保持代码模块化：我们坚持“单一文件不超过 500 行”的铁律。
2. 安全优先：任何涉及 URL 请求、文件读写、参数解析的 PR，必须补充对应的异常用例和安全边界测试。
3. 拥抱原生：前端功能尽量使用现代浏览器提供的原生 API (如 `dialog`, `crypto.subtle`, `history.pushState`)。

---
*构建于 2026 年，为了更安全、更专注的 API 调试体验。*
