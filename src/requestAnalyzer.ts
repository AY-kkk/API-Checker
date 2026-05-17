import { ParseResult, parseAndFixCurl } from './parser';

export const API_KEY_PLACEHOLDER = '{{API_KEY}}';

export type IssueLevel = 'error' | 'warning' | 'info';
export type TemplateId = 'generic-http' | 'chat-completions';
export type HighlightType = 'syntax' | 'missing' | 'logic';
export type FixSuggestionType = 'replace' | 'insert';

export interface IssueHighlight {
  target: 'curl';
  start: number;
  end: number;
  type: HighlightType;
}

export interface FixSuggestion {
  target: 'curl';
  type: FixSuggestionType;
  text: string;
  start?: number;
  end?: number;
  reason?: string;
}

export interface ParameterIssue {
  level: IssueLevel;
  parameter: string;
  location: string;
  message: string;
  requirement: string;
  example: unknown;
  docsUrl?: string;
  highlight?: IssueHighlight;
  fixSuggestion?: FixSuggestion;
}

export interface ParameterTemplate {
  id: TemplateId;
  name: string;
  description: string;
  curl: string;
  docsUrl?: string;
}

export interface RequestAnalysisReport {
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

const SUPPORTED_METHODS = new Set([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
]);

const CHAT_ROLES = new Set(['system', 'user', 'assistant', 'tool']);

export const PARAMETER_TEMPLATES: Record<TemplateId, ParameterTemplate> = {
  'generic-http': {
    id: 'generic-http',
    name: '通用 HTTP 请求',
    description: '适用于 REST API、Webhook 等普通 HTTP 接口。',
    curl: "curl -X GET 'https://api.example.com/resource' -H 'Accept: application/json'",
    docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP',
  },
  'chat-completions': {
    id: 'chat-completions',
    name: 'Chat Completions 请求',
    description: '适用于大模型对话补全接口，包含 model、messages、stream 等字段。',
    curl:
      "curl -X POST 'https://api.example.com/v1/chat/completions' " +
      "-H 'Authorization: Bearer {{API_KEY}}' " +
      "-H 'Content-Type: application/json' " +
      "-d '{\"model\":\"demo-model\",\"messages\":[{\"role\":\"user\",\"content\":\"你好\"}],\"stream\":true}'",
    docsUrl: 'https://platform.openai.com/docs/api-reference/chat/create',
  },
};

export function analyzeCurlRequest(rawCurl: string, templateId?: TemplateId): RequestAnalysisReport {
  const parseResult = parseAndFixCurl(rawCurl);
  const template = resolveTemplate(parseResult, templateId);
  const issues: ParameterIssue[] = [
    ...analyzeGenericHttp(parseResult, rawCurl),
  ];

  if (template.id === 'chat-completions') {
    issues.push(...analyzeChatCompletions(parseResult, rawCurl));
  }

  return {
    valid: !issues.some(issue => issue.level === 'error'),
    template,
    issues,
    parse: {
      method: parseResult.requestOptions.method,
      url: parseResult.requestOptions.url,
      hasBody: parseResult.requestOptions.body !== undefined,
      headerNames: Object.keys(parseResult.requestOptions.headers),
    },
  };
}

function resolveTemplate(parseResult: ParseResult, templateId?: TemplateId): ParameterTemplate {
  if (templateId) {
    return PARAMETER_TEMPLATES[templateId];
  }

  const body = parseResult.requestOptions.body;
  const url = parseResult.requestOptions.url.toLowerCase();
  if (
    url.includes('/chat/completions') ||
    (isRecord(body) && ('messages' in body || 'model' in body))
  ) {
    return PARAMETER_TEMPLATES['chat-completions'];
  }

  return PARAMETER_TEMPLATES['generic-http'];
}

function analyzeGenericHttp(parseResult: ParseResult, rawCurl: string): ParameterIssue[] {
  const issues: ParameterIssue[] = [];
  const { method, url, headers, body } = parseResult.requestOptions;
  const urlRange = findCurlRange(rawCurl, url);
  const bodyRange = findBodyRange(rawCurl);

  if (!url) {
    issues.push(createIssue({
      level: 'error',
      parameter: 'url',
      location: 'request.url',
      message: '未能从 cURL 中提取 URL。',
      requirement: '请求必须包含一个以 http 或 https 开头的 URL。',
      example: 'https://api.example.com/resource',
      docsUrl: 'https://developer.mozilla.org/docs/Learn/Common_questions/Web_mechanics/What_is_a_URL',
      highlight: bodyRange ? undefined : createMissingHighlight(rawCurl),
      fixSuggestion: createInsertSuggestion(rawCurl, " 'https://api.example.com/resource'", '补充请求 URL。'),
    }));
  } else {
    try {
      const parsedUrl = new URL(url);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        issues.push(createIssue({
          level: 'error',
          parameter: 'url',
          location: 'request.url',
          message: `URL 协议 ${parsedUrl.protocol} 不受支持。`,
          requirement: 'URL 协议必须是 http 或 https。',
          example: 'https://api.example.com/resource',
          highlight: urlRange ? { ...urlRange, target: 'curl', type: 'syntax' } : undefined,
          fixSuggestion: urlRange ? { ...urlRange, target: 'curl', type: 'replace', text: 'https://api.example.com/resource', reason: '替换为合法 URL。' } : undefined,
        }));
      }
    } catch (error) {
      issues.push(createIssue({
        level: 'error',
        parameter: 'url',
        location: 'request.url',
        message: 'URL 格式不合法。',
        requirement: 'URL 必须是合法的绝对地址。',
        example: 'https://api.example.com/resource',
        highlight: urlRange ? { ...urlRange, target: 'curl', type: 'syntax' } : undefined,
        fixSuggestion: urlRange ? { ...urlRange, target: 'curl', type: 'replace', text: 'https://api.example.com/resource', reason: '替换为合法 URL。' } : undefined,
      }));
    }
  }

  if (!SUPPORTED_METHODS.has(method)) {
    issues.push(createIssue({
      level: 'error',
      parameter: 'method',
      location: 'request.method',
      message: `请求方法 ${method || '(空)'} 不受支持。`,
      requirement: '请求方法必须是 GET、POST、PUT、PATCH、DELETE、HEAD 或 OPTIONS。',
      example: 'POST',
      docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP/Methods',
      highlight: findCurlRange(rawCurl, method),
      fixSuggestion: createReplaceSuggestion(rawCurl, method, 'POST', '替换为受支持的 HTTP 方法。'),
    }));
  }

  if (parseResult.diagnostics.length > 0) {
    issues.push(createIssue({
      level: 'warning',
      parameter: 'body',
      location: 'request.body',
      message: '请求体曾被自动修复，建议确认修复结果是否符合预期。',
      requirement: 'JSON Body 应是完整且可解析的 JSON 字符串。',
      example: { name: 'Alice' },
      highlight: bodyRange ? { ...bodyRange, target: 'curl', type: 'syntax' } : undefined,
      fixSuggestion: bodyRange ? { ...bodyRange, target: 'curl', type: 'replace', text: stringifyBody(parseResult.requestOptions.body), reason: '使用自动修复后的 JSON Body。' } : undefined,
    }));
  }

  const contentType = findHeader(headers, 'content-type');
  if (body !== undefined && isRecord(body) && !contentType?.includes('application/json')) {
    issues.push(createIssue({
      level: 'warning',
      parameter: 'Content-Type',
      location: 'headers.Content-Type',
      message: '请求体是 JSON 对象，但 Header 未声明 application/json。',
      requirement: 'JSON 请求体建议携带 Content-Type: application/json。',
      example: 'Content-Type: application/json',
      docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP/Headers/Content-Type',
      highlight: createMissingHighlight(rawCurl),
      fixSuggestion: createInsertSuggestion(rawCurl, " -H 'Content-Type: application/json'", '补充 JSON Content-Type Header。'),
    }));
  }

  const authHeader = findHeader(headers, 'authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ') && authHeader.trim() === 'Bearer') {
    issues.push(createIssue({
      level: 'error',
      parameter: 'Authorization',
      location: 'headers.Authorization',
      message: 'Authorization Header 缺少 Bearer Token。',
      requirement: `请使用 Bearer ${API_KEY_PLACEHOLDER} 或 Bearer <真实密钥>。`,
      example: `Authorization: Bearer ${API_KEY_PLACEHOLDER}`,
      docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP/Headers/Authorization',
      highlight: createHeaderHighlight(rawCurl, 'Authorization'),
      fixSuggestion: createReplaceSuggestion(rawCurl, 'Authorization: Bearer', `Authorization: Bearer ${API_KEY_PLACEHOLDER}`, '补充 Bearer Token 占位符。'),
    }));
  }

  if (rawHeadersContainPlaceholder(headers)) {
    issues.push(createIssue({
      level: 'info',
      parameter: 'Authorization',
      location: 'headers.Authorization',
      message: `检测到 ${API_KEY_PLACEHOLDER} 占位符，执行前需要用会话密钥临时替换。`,
      requirement: '密钥只应在当前会话内输入，不应写入持久化存储。',
      example: `Authorization: Bearer ${API_KEY_PLACEHOLDER}`,
    }));
  }

  return issues;
}

function analyzeChatCompletions(parseResult: ParseResult, rawCurl: string): ParameterIssue[] {
  const issues: ParameterIssue[] = [];
  const body = parseResult.requestOptions.body;
  const docsUrl = PARAMETER_TEMPLATES['chat-completions'].docsUrl;
  const bodyRange = findBodyRange(rawCurl);

  if (!isRecord(body)) {
    return [
      createIssue({
        level: 'error',
        parameter: 'body',
        location: 'request.body',
        message: 'Chat Completions 请求体必须是 JSON 对象。',
        requirement: '请求体至少包含 model 和 messages 字段。',
        example: { model: 'demo-model', messages: [{ role: 'user', content: '你好' }] },
        docsUrl,
        highlight: bodyRange ? { ...bodyRange, target: 'curl', type: 'syntax' } : createMissingHighlight(rawCurl),
        fixSuggestion: createInsertSuggestion(rawCurl, ` -d '${JSON.stringify({ model: 'demo-model', messages: [{ role: 'user', content: '你好' }] })}'`, '补充 Chat Completions JSON 请求体。'),
      }),
    ];
  }

  if (typeof body.model !== 'string' || body.model.trim() === '') {
    issues.push(createIssue({
      level: 'error',
      parameter: 'model',
      location: 'body.model',
      message: 'model 必须是非空字符串。',
      requirement: 'model 用于指定要调用的模型 ID。',
      example: 'ep-20260507181302-cbjpw',
      docsUrl,
      highlight: createMissingHighlight(rawCurl),
      fixSuggestion: createJsonFieldSuggestion(rawCurl, body, 'model', 'ep-20260507181302-cbjpw', '补充模型 ID。'),
    }));
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    issues.push(createIssue({
      level: 'error',
      parameter: 'messages',
      location: 'body.messages',
      message: 'messages 必须是非空数组。',
      requirement: 'messages 需要包含至少一条 role/content 消息。',
      example: [{ role: 'user', content: '你好' }],
      docsUrl,
      highlight: createMissingHighlight(rawCurl),
      fixSuggestion: createJsonFieldSuggestion(rawCurl, body, 'messages', [{ role: 'user', content: '你好' }], '补充消息数组。'),
    }));
  } else {
    body.messages.forEach((message, index) => {
      const location = `body.messages[${index}]`;
      if (!isRecord(message)) {
        issues.push(createIssue({
          level: 'error',
          parameter: 'messages',
          location,
          message: 'messages 中的每一项都必须是对象。',
          requirement: '每条消息需要包含 role 和 content。',
          example: { role: 'user', content: '你好' },
          docsUrl,
          highlight: bodyRange ? { ...bodyRange, target: 'curl', type: 'logic' } : undefined,
        }));
        return;
      }

      if (typeof message.role !== 'string' || !CHAT_ROLES.has(message.role)) {
        issues.push(createIssue({
          level: 'error',
          parameter: 'role',
          location: `${location}.role`,
          message: '消息 role 不合法。',
          requirement: 'role 必须是 system、user、assistant 或 tool。',
          example: 'user',
          docsUrl,
          highlight: findCurlRange(rawCurl, String(message.role || 'role')),
        }));
      }

      if (message.content === undefined || message.content === null || message.content === '') {
        issues.push(createIssue({
          level: 'error',
          parameter: 'content',
          location: `${location}.content`,
          message: '消息 content 不能为空。',
          requirement: 'content 应包含本轮对话的文本或合法内容结构。',
          example: '请总结这段内容。',
          docsUrl,
          highlight: createMissingHighlight(rawCurl),
        }));
      }
    });
  }

  if (body.max_tokens !== undefined && (!Number.isInteger(body.max_tokens) || body.max_tokens <= 0)) {
    issues.push(createIssue({
      level: 'error',
      parameter: 'max_tokens',
      location: 'body.max_tokens',
      message: 'max_tokens 必须是正整数。',
      requirement: 'max_tokens 用于限制最大生成 Token 数，应大于 0。',
      example: 1024,
      docsUrl,
      highlight: createJsonValueHighlight(rawCurl, 'max_tokens'),
      fixSuggestion: createReplaceSuggestion(rawCurl, String(body.max_tokens), '1024', '替换为正整数。'),
    }));
  }

  if (body.stream !== undefined && typeof body.stream !== 'boolean') {
    issues.push(createIssue({
      level: 'error',
      parameter: 'stream',
      location: 'body.stream',
      message: 'stream 必须是布尔值。',
      requirement: 'stream 用于控制是否使用 SSE 流式响应。',
      example: true,
      docsUrl,
      highlight: createJsonValueHighlight(rawCurl, 'stream'),
      fixSuggestion: createReplaceSuggestion(rawCurl, String(body.stream), 'true', '替换为布尔值 true 或 false。'),
    }));
  } else if (body.stream === true) {
    issues.push(createIssue({
      level: 'info',
      parameter: 'stream',
      location: 'body.stream',
      message: '当前请求将返回 SSE 流式响应，Schema 会基于 data 分块推导。',
      requirement: '调用方需要按 Server-Sent Events 格式消费响应。',
      example: 'data: {"choices":[...]}',
      docsUrl: 'https://developer.mozilla.org/docs/Web/API/Server-sent_events',
    }));
  }

  return issues;
}

function createIssue(issue: ParameterIssue): ParameterIssue {
  return issue;
}

function findCurlRange(rawCurl: string, text?: string): IssueHighlight | undefined {
  if (!text) return undefined;
  const index = rawCurl.indexOf(text);
  if (index < 0) return undefined;
  return { target: 'curl', start: index, end: index + text.length, type: 'logic' };
}

function findBodyRange(rawCurl: string): IssueHighlight | undefined {
  const dataIndex = rawCurl.search(/\s--?(d|data|data-raw)\b/);
  if (dataIndex < 0) return undefined;
  const bodyStart = rawCurl.indexOf('{', dataIndex);
  if (bodyStart < 0) return undefined;
  return { target: 'curl', start: bodyStart, end: rawCurl.length, type: 'syntax' };
}

function createHeaderHighlight(rawCurl: string, headerName: string): IssueHighlight | undefined {
  const pattern = new RegExp(`${escapeRegExp(headerName)}[^'"]*`, 'i');
  const match = rawCurl.match(pattern);
  if (!match || match.index === undefined) return undefined;
  return { target: 'curl', start: match.index, end: match.index + match[0].length, type: 'syntax' };
}

function createJsonValueHighlight(rawCurl: string, fieldName: string): IssueHighlight | undefined {
  const pattern = new RegExp(`"${escapeRegExp(fieldName)}"\\s*:\\s*([^,}\\]]+)`);
  const match = rawCurl.match(pattern);
  if (!match || match.index === undefined) return undefined;
  const start = match.index + match[0].indexOf(match[1]);
  return { target: 'curl', start, end: start + match[1].length, type: 'logic' };
}

function createMissingHighlight(rawCurl: string): IssueHighlight {
  return { target: 'curl', start: rawCurl.length, end: rawCurl.length, type: 'missing' };
}

function createReplaceSuggestion(rawCurl: string, source: string | undefined, text: string, reason: string): FixSuggestion | undefined {
  if (!source) return undefined;
  const range = findCurlRange(rawCurl, source);
  if (!range) return undefined;
  return { target: 'curl', type: 'replace', start: range.start, end: range.end, text, reason };
}

function createInsertSuggestion(rawCurl: string, text: string, reason: string): FixSuggestion {
  return { target: 'curl', type: 'insert', start: rawCurl.length, end: rawCurl.length, text, reason };
}

function createJsonFieldSuggestion(rawCurl: string, body: Record<string, any>, fieldName: string, value: unknown, reason: string): FixSuggestion | undefined {
  const bodyRange = findBodyRange(rawCurl);
  if (!bodyRange || !isRecord(body)) return undefined;
  const nextBody = { ...body, [fieldName]: value };
  return { target: 'curl', type: 'replace', start: bodyRange.start, end: bodyRange.end, text: JSON.stringify(nextBody), reason };
}

function stringifyBody(body: unknown): string {
  if (typeof body === 'string') return body;
  try {
    return JSON.stringify(body);
  } catch {
    return String(body || '');
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findHeader(headers: Record<string, string>, expectedName: string): string | undefined {
  const entry = Object.entries(headers).find(([name]) => name.toLowerCase() === expectedName);
  return entry?.[1];
}

function rawHeadersContainPlaceholder(headers: Record<string, string>): boolean {
  return Object.values(headers).some(value => value.includes(API_KEY_PLACEHOLDER));
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
