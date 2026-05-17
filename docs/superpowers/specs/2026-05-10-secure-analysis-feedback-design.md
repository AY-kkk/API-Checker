# 安全密钥、参数分析与错误反馈设计文档

## 目标

在现有 API 走查工具基础上补齐三类能力：

1. 前端会话级密钥输入：密钥只存在当前页面会话内，不写入 `localStorage`、`sessionStorage`、Cookie 或 URL。
2. 请求参数分析系统：对用户提交的 cURL 做通用 HTTP 和 Chat Completions 参数检查，返回结构化问题报告。
3. 智能错误反馈机制：对执行失败结果做错误分类，返回错误类型、位置、建议、排查步骤和文档链接。

## 范围

本阶段先实现后端可复用基础模块：

- `src/requestAnalyzer.ts`：解析 cURL 结果，输出参数问题、模板信息和有效性判断。
- `src/errorClassifier.ts`：根据执行结果和参数分析结果，输出结构化错误反馈。

暂不在本阶段接入前端 UI 或修改 `/api/analyze` 返回结构，避免一次变更过大。后续可新增 `/api/inspect` 并在前端接入实时检查、密钥占位符替换和错误反馈展示。

## 密钥设计

推荐采用 `{{API_KEY}}` 占位符替换：

```bash
curl -X POST 'https://example.com/v1/chat/completions' \
  -H 'Authorization: Bearer {{API_KEY}}' \
  -H 'Content-Type: application/json' \
  -d '{"model":"demo","messages":[{"role":"user","content":"hello"}]}'
```

前端输入密钥后使用 Web Crypto API 在内存中加密，提交请求前临时解密并替换占位符。页面刷新、关闭或重新加载后，内存态数据自动丢失。UI 必须显示提示：`密钥不会被保存`。

## 请求参数分析

分析结果结构：

```ts
interface RequestAnalysisReport {
  valid: boolean;
  template: ParameterTemplate;
  issues: ParameterIssue[];
  parse: {
    method: string;
    url: string;
    hasBody: boolean;
    headerNames: string[];
  };
}
```

通用 HTTP 规则：

- URL 必须存在并使用 `http` 或 `https`。
- Method 必须属于 `GET`、`POST`、`PUT`、`PATCH`、`DELETE`、`HEAD`、`OPTIONS`。
- Header 必须是 `Key: Value` 形式。
- JSON Body 应搭配 `Content-Type: application/json`。
- 如果检测到认证 Header 但没有 `{{API_KEY}}` 或真实值，给出警告。

Chat Completions 规则：

- `model` 必须是非空字符串。
- `messages` 必须是非空数组。
- `messages[].role` 必须属于 `system`、`user`、`assistant`、`tool`。
- `messages[].content` 必须存在。
- `max_tokens` 如存在，必须是正整数。
- `stream` 如存在，必须是布尔值。

## 错误反馈

错误反馈结构：

```ts
interface ErrorFeedback {
  type: ErrorFeedbackType;
  title: string;
  location: string;
  message: string;
  suggestions: string[];
  troubleshootingSteps: string[];
  docsUrl?: string;
}
```

首批错误类型：

- `syntax_error`：cURL 或 JSON 格式错误。
- `invalid_parameters`：参数语义错误。
- `authentication_failed`：401 或 403。
- `rate_limited`：429。
- `service_unavailable`：502、503、504。
- `network_error`：请求未收到响应、DNS、连接失败、超时。
- `unknown_error`：无法归类的错误。

## 后续接入

1. 新增 `POST /api/inspect`，仅返回参数分析结果，不发起真实请求。
2. 在 `POST /api/analyze` 内先调用 `analyzeCurlRequest`，如果存在阻断级错误，可返回 400 或继续执行但带上问题报告。
3. 执行失败时调用 `classifyExecutionError`，在响应中增加 `errorFeedback`。
4. 前端新增密钥输入框、模板选择、实时检查、错误复制和分享功能。

## 自检

- 无占位的待定项。
- 设计与现有模块边界一致：解析在 `parser.ts`，执行在 `executor.ts`，响应结构在 `schemaGenerator.ts`，参数分析和错误分类独立新增。
- 本阶段范围明确，只创建基础模块，不做 UI 和 API 大范围改动。
