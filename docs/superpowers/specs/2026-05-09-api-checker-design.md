# 自动化 API 走查工具 - 设计文档

**日期**: 2026-05-09
**目标受众**: 产品同学（主要）、测试同学
**核心场景**: 用户粘贴 cURL，工具自动解析并修复格式错误（如 JSON 截断），执行请求并生成可读的结构化响应及断言建议。

## 1. 架构与模块划分 (MVP阶段)

MVP（最小可行产品）聚焦于核心链路，优先实现模块 1。整体划分为三个模块：

### 模块 1：智能 cURL 解析与修复器 (Smart cURL Parser)
- **输入**: 原始 cURL 字符串（可能存在格式错误，如缺失引号、括号）。
- **处理逻辑**:
  1. **词法解析**: 提取 URL、HTTP Method、Headers、Body。
  2. **智能修复**: 针对 Body 中的 JSON 字符串，若存在语法错误，使用启发式补全（补齐尾部 `}`、`]`、`'` 或 `"` 等）。
- **输出**: 
  - 修复后的标准 cURL 字符串（可直接运行）。
  - 解析后的标准请求对象（Method, URL, Headers, Body）。

### 模块 2：请求探测与执行引擎 (Probing Engine)
- **输入**: 标准请求对象。
- **处理逻辑**: 
  - 封装 HTTP 客户端发起真实请求。
  - 捕获状态码、响应耗时、响应头、原始响应体。
  - 基础错误处理（如网络超时、DNS 错误拦截）。
- **输出**: 完整 HTTP 响应上下文。

### 模块 3：响应格式生成器 (Schema Generator)
- **输入**: 原始 HTTP 响应体。
- **处理逻辑**:
  - 校验响应体是否为有效 JSON。
  - 遍历并推导全量 JSON 结构 (Schema)，标记各字段类型（`string`, `number`, `boolean`, `array`, `object`）。
- **输出**:
  - 层级可视化的 JSON 树。
  - 推荐的基础断言列表（如 `status == "success"`, `data.id is string`）。

## 2. 接口与数据流设计

针对模块 1（优先实现部分），建议提供以下接口：

```typescript
interface ParseResult {
  isValid: boolean;         // 原始输入是否完美无错
  originalCurl: string;     // 原始输入
  fixedCurl: string;        // 修复后的标准 cURL
  requestOptions: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: string | object;
  };
  diagnostics: string[];    // 修复日志/错误提示，如 "已自动补全尾部缺失的 '}'"
}

// 核心方法
function parseAndFixCurl(rawCurl: string): ParseResult;
```

## 3. 演进路线
1. **第一阶段**：完成模块 1（cURL 解析与 JSON 修复）。
2. **第二阶段**：完成模块 2 与模块 3（请求执行与响应 Schema 生成）。
3. **第三阶段**：构建 Web UI 包装上述模块，并加入基础安全检查和轻量性能基准记录。
