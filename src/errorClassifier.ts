import { ExecutionResult } from './executor';
import { ParameterIssue, RequestAnalysisReport } from './requestAnalyzer';

export type ErrorFeedbackType =
  | 'syntax_error'
  | 'invalid_parameters'
  | 'authentication_failed'
  | 'rate_limited'
  | 'service_unavailable'
  | 'network_error'
  | 'unknown_error';

export interface ErrorFeedback {
  type: ErrorFeedbackType;
  title: string;
  location: string;
  message: string;
  suggestions: string[];
  troubleshootingSteps: string[];
  docsUrl?: string;
}

export function classifyParameterIssues(report: RequestAnalysisReport): ErrorFeedback | null {
  const blockingIssues = report.issues.filter(issue => issue.level === 'error');
  if (blockingIssues.length === 0) {
    return null;
  }

  const firstIssue = blockingIssues[0];
  return {
    type: isSyntaxLikeIssue(firstIssue) ? 'syntax_error' : 'invalid_parameters',
    title: isSyntaxLikeIssue(firstIssue) ? '请求格式错误' : '请求参数无效',
    location: firstIssue.location,
    message: firstIssue.message,
    suggestions: [
      firstIssue.requirement,
      `参考示例：${formatExample(firstIssue.example)}`,
      '先修复错误级问题，再重新发起走查。',
    ],
    troubleshootingSteps: [
      `定位到 ${firstIssue.location} 字段并检查输入值。`,
      '对照参数模板确认字段名称、类型和必填项。',
      '如果请求体是 JSON，请先确认括号、引号和逗号完整。',
    ],
    docsUrl: firstIssue.docsUrl,
  };
}

export function classifyExecutionError(
  execution: ExecutionResult,
  report?: RequestAnalysisReport,
): ErrorFeedback | null {
  const parameterFeedback = report ? classifyParameterIssues(report) : null;
  if (parameterFeedback) {
    return parameterFeedback;
  }

  if (execution.success) {
    return null;
  }

  if (execution.statusCode === 401 || execution.statusCode === 403) {
    return {
      type: 'authentication_failed',
      title: '认证失败',
      location: 'headers.Authorization',
      message: `目标服务返回 ${execution.statusCode}，通常表示密钥缺失、无效或权限不足。`,
      suggestions: [
        '确认 cURL 中使用了 Authorization Header。',
        '确认 Header 格式为 Authorization: Bearer {{API_KEY}} 或 Bearer <真实密钥>。',
        '检查密钥是否具备访问当前端点、模型或资源的权限。',
      ],
      troubleshootingSteps: [
        '在前端会话密钥输入框重新输入密钥，确认提示为“密钥不会被保存”。',
        '用最小请求体重试，排除请求参数干扰。',
        '到目标服务控制台检查密钥状态、权限范围和过期时间。',
      ],
      docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP/Status/401',
    };
  }

  if (execution.statusCode === 400 || execution.statusCode === 422) {
    return {
      type: 'invalid_parameters',
      title: '目标服务判定参数无效',
      location: 'request.body',
      message: `目标服务返回 ${execution.statusCode}，表示请求参数可能不符合接口要求。`,
      suggestions: [
        '检查必填字段是否缺失。',
        '检查 JSON 字段类型是否符合模板要求。',
        '对照错误响应体中的 message、code 或 detail 字段进一步定位。',
      ],
      troubleshootingSteps: [
        '展开“请求参数分析”并优先修复 error 级问题。',
        '将请求体缩减到最小可运行示例。',
        '逐个恢复业务字段，确认具体哪个字段触发错误。',
      ],
      docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP/Status/400',
    };
  }

  if (execution.statusCode === 429) {
    return {
      type: 'rate_limited',
      title: '请求触发限流',
      location: 'target.service',
      message: '目标服务返回 429，表示当前调用频率或配额超过限制。',
      suggestions: [
        '降低并发或请求频率。',
        '检查当前密钥或账号的速率限制与剩余额度。',
        '稍后重试，或联系服务方提高限额。',
      ],
      troubleshootingSteps: [
        '确认是否在短时间内重复点击了走查按钮。',
        '检查响应 Header 是否包含 Retry-After。',
        '使用更小的请求体进行单次验证。',
      ],
      docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP/Status/429',
    };
  }

  if ([502, 503, 504].includes(execution.statusCode)) {
    return {
      type: 'service_unavailable',
      title: '目标服务不可用',
      location: 'target.service',
      message: `目标服务返回 ${execution.statusCode}，可能是网关、上游服务或超时问题。`,
      suggestions: [
        '稍后重试，确认目标服务是否恢复。',
        '检查 URL 是否指向正确环境。',
        '如果是长耗时接口，确认服务端超时配置是否足够。',
      ],
      troubleshootingSteps: [
        '使用健康检查或简单 GET 接口确认服务可用性。',
        '在终端直接执行修复后的 cURL，排除前端页面因素。',
        '查看目标服务监控、网关日志或错误告警。',
      ],
      docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP/Status/503',
    };
  }

  if (execution.statusCode === 0) {
    return {
      type: 'network_error',
      title: '网络请求失败',
      location: 'network',
      message: execution.error || '请求未收到目标服务响应。',
      suggestions: [
        '检查目标 URL 是否可访问。',
        '确认本机网络、代理或 VPN 状态。',
        '检查目标域名 DNS 是否可解析。',
      ],
      troubleshootingSteps: [
        '复制修复后的 cURL 在终端执行。',
        '使用浏览器或 curl 访问同域名的健康检查接口。',
        '如果是内网服务，确认当前网络环境具备访问权限。',
      ],
      docsUrl: 'https://developer.mozilla.org/docs/Web/HTTP/Guides/Messages',
    };
  }

  return {
    type: 'unknown_error',
    title: '未知执行错误',
    location: 'execution',
    message: execution.error || `请求失败，状态码：${execution.statusCode || '未知'}`,
    suggestions: [
      '查看执行概览中的状态码、响应头和响应体。',
      '对照接口文档确认请求格式。',
      '如问题持续出现，请保留完整错误信息给后端或平台同学排查。',
    ],
    troubleshootingSteps: [
      '确认参数分析报告是否有 warning 或 error。',
      '使用最小请求模板重试。',
      '复制结构化错误信息并附带目标接口文档链接。',
    ],
  };
}

function isSyntaxLikeIssue(issue: ParameterIssue): boolean {
  return issue.parameter === 'url' || issue.parameter === 'body';
}

function formatExample(example: unknown): string {
  if (typeof example === 'string') {
    return example;
  }

  try {
    return JSON.stringify(example);
  } catch (error) {
    return String(example);
  }
}
