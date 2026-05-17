const analyzeForm = document.querySelector("#analyzeForm");
const curlInput = document.querySelector("#curlInput");
const curlLength = document.querySelector("#curlLength");
const templateSelect = document.querySelector("#templateSelect");
const sessionKeyInput = document.querySelector("#sessionKeyInput");
const keyStatus = document.querySelector("#keyStatus");
const saveKeyButton = document.querySelector("#saveKeyButton");
const clearKeyButton = document.querySelector("#clearKeyButton");
const analyzeButton = document.querySelector("#analyzeButton");
const inspectButton = document.querySelector("#inspectButton");
const buttonText = document.querySelector("#buttonText");
const sampleButton = document.querySelector("#sampleButton");
const clearButton = document.querySelector("#clearButton");
const copyButton = document.querySelector("#copyButton");
const errorMessage = document.querySelector("#errorMessage");
const infoMessage = document.querySelector("#infoMessage");
const resultRoot = document.querySelector("#resultRoot");
const serviceStatus = document.querySelector("#serviceStatus");
const API_KEY_PLACEHOLDER = "{{API_KEY}}";
const sampleCurls = {
  "generic-http":
    "curl -X GET 'https://jsonplaceholder.typicode.com/todos/1' -H 'Accept: application/json'",
  "chat-completions":
    "curl -X POST 'https://api.example.com/v1/chat/completions' " +
    "-H 'Authorization: Bearer {{API_KEY}}' " +
    "-H 'Content-Type: application/json' " +
    "-d '{\"model\":\"demo-model\",\"messages\":[{\"role\":\"user\",\"content\":\"你好\"}],\"stream\":true}'",
};
const emptyResultText = "还没有分析结果。请在左侧粘贴 cURL，或点击“填充示例”快速体验。";
const logger = window.debugLogger || console;
let latestResultText = "";
let sessionCryptoKey = null;
let encryptedSessionKey = null;
window.simulateLocalStorageFailureLog = function simulateLocalStorageFailureLog() {
  const error = new DOMException("模拟 localStorage 配额超限", "QuotaExceededError");
  logger.logStorageFailure?.({ module: "app", operation: "simulate-write-history", key: "debugLocalStorageKey", error, extra: { attemptedRecordCount: 1, attemptedPayloadBytes: 2048 } });
  return "已触发 localStorage 失败日志，请在控制台筛选：localStorage 操作失败";
};
function setLoading(isLoading, mode = "analyze") {
  analyzeButton.disabled = isLoading;
  inspectButton.disabled = isLoading;
  sampleButton.disabled = isLoading;
  clearButton.disabled = isLoading;
  saveKeyButton.disabled = isLoading;
  clearKeyButton.disabled = isLoading;
  buttonText.textContent = isLoading && mode === "analyze" ? "分析中..." : "开始分析";
  if (isLoading && mode === "analyze" && !analyzeButton.querySelector(".spinner")) {
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    spinner.setAttribute("aria-hidden", "true");
    analyzeButton.prepend(spinner);
  }
  if (!isLoading) {
    const spinner = analyzeButton.querySelector(".spinner");
    if (spinner) spinner.remove();
  }
}
function showMessage(element, message) {
  element.textContent = message;
  element.classList.toggle("show", Boolean(message));
}
function formatJson(value) {
  if (value === null || value === undefined) return "无数据";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch (error) {
    return "结果序列化失败：" + (error.message || "未知错误");
  }
}
function createPreBlock(content) {
  const pre = document.createElement("pre");
  pre.textContent = content;
  return pre;
}
function createMetric(label, value) {
  const metric = document.createElement("div");
  const labelNode = document.createElement("span");
  const valueNode = document.createElement("strong");
  metric.className = "metric";
  labelNode.textContent = label;
  valueNode.textContent = value;
  metric.append(labelNode, valueNode);
  return metric;
}
function createDetails(title, badgeText, badgeClass, content, isOpen) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  const titleNode = document.createElement("span");
  const badge = document.createElement("span");
  const resultContent = document.createElement("div");
  details.className = "result-section";
  details.open = Boolean(isOpen);
  titleNode.textContent = title;
  badge.className = "badge " + badgeClass;
  badge.textContent = badgeText;
  resultContent.className = "result-content";
  resultContent.appendChild(createPreBlock(content));
  summary.append(titleNode, badge);
  details.append(summary, resultContent);
  return details;
}
function createIssueList(issues) {
  const list = document.createElement("div");
  list.className = "issue-list";
  if (!Array.isArray(issues) || issues.length === 0) {
    const empty = document.createElement("div");
    empty.className = "issue-empty";
    empty.textContent = "未发现 error 级问题，可继续执行分析。";
    list.appendChild(empty);
    return list;
  }
  issues.forEach((issue) => {
    const item = document.createElement("article");
    const header = document.createElement("div");
    const title = document.createElement("strong");
    const level = document.createElement("span");
    const message = document.createElement("p");
    const meta = document.createElement("p");
    item.className = "issue-card issue-" + issue.level;
    header.className = "issue-header";
    title.textContent = issue.parameter || "未知参数";
    level.className = "badge " + getIssueBadgeClass(issue.level);
    level.textContent = issue.level || "info";
    message.textContent = issue.message || "无问题描述。";
    meta.textContent = `${issue.location || "未知位置"} · ${issue.requirement || "无修复建议"}`;
    header.append(title, level);
    item.append(header, message, meta);
    list.appendChild(item);
  });
  return list;
}
function getIssueBadgeClass(level) {
  if (level === "error") return "badge-danger";
  if (level === "warning") return "badge-warning";
  return "badge-neutral";
}
function renderEmptyState() {
  const emptyState = document.createElement("div");
  emptyState.className = "empty-state";
  emptyState.textContent = emptyResultText;
  resultRoot.replaceChildren(emptyState);
}
function createInspectionBlock(inspectionResult) {
  const inspection = inspectionResult.inspection || {};
  const parse = inspection.parse || {};
  const issues = inspection.issues || [];
  const rawCurl = inspectionResult.__rawCurl || "";
  const fixedCurl = inspectionResult.__fixedCurl || "";
  const wrapper = document.createElement("section");
  const summaryGrid = document.createElement("div");
  const issueContainer = document.createElement("div");
  const templateName = inspection.template?.name || "未识别模板";
  wrapper.className = "inspection-block";
  summaryGrid.className = "summary-grid";
  summaryGrid.append(
    createMetric("模板", templateName),
    createMetric("参数状态", inspection.valid ? "通过" : "需修复"),
    createMetric("问题数量", String(issues.length))
  );
  issueContainer.className = "result-section static-section";
  issueContainer.appendChild(createIssueList(issues));
  wrapper.append(
    summaryGrid,
    createDetails("修复后的请求摘要", "JSON", "badge-neutral", formatJson(parse), true),
    issueContainer,
    window.formatGuide?.createFormatFixGuide(issues, {
      rawCurl,
      fixedCurl,
      onApply: (value) => {
        curlInput.value = value;
        curlInput.dispatchEvent(new Event("input"));
        showMessage(infoMessage, "已应用修复建议到 cURL 输入框。");
      },
    }) || document.createDocumentFragment(),
    createDetails("错误反馈", inspectionResult.errorFeedback ? "建议" : "无", "badge-neutral", formatJson(inspectionResult.errorFeedback), false)
  );
  return wrapper;
}
function renderInspection(inspectionResult) {
  const wrapper = document.createElement("div");
  const title = document.createElement("h3");
  title.className = "section-title";
  title.textContent = "请求参数分析";
  wrapper.append(title, createInspectionBlock(inspectionResult));
  resultRoot.replaceChildren(wrapper);
  latestResultText = formatJson(inspectionResult);
  copyButton.disabled = false;
  serviceStatus.textContent = inspectionResult.inspection?.valid ? "参数通过" : "参数需修复";
}
function renderResult(result) {
  const execution = result.execution || {};
  const parse = result.parse || {};
  const analysis = result.analysis || {};
  const wrapper = document.createElement("div");
  const summaryGrid = document.createElement("div");
  const successBadgeClass = execution.success ? "badge-success" : "badge-danger";
  const statusText = execution.statusCode ? String(execution.statusCode) : "未返回";
  const inspectionTitle = document.createElement("h3");
  const analysisTitle = document.createElement("h3");
  summaryGrid.className = "summary-grid";
  inspectionTitle.className = "section-title";
  analysisTitle.className = "section-title";
  inspectionTitle.textContent = "请求参数分析";
  analysisTitle.textContent = "执行与响应分析";
  summaryGrid.append(
    createMetric("HTTP 状态码", statusText),
    createMetric("耗时", execution.durationMs ? execution.durationMs + " ms" : "未知"),
    createMetric("原始 cURL", parse.isValidOriginal ? "格式有效" : "已尝试修复")
  );
  const inspectionResult = result.__inspectResult || {
    inspection: result.inspection || {},
    errorFeedback: result.errorFeedback || null,
  };
  wrapper.append(
    inspectionTitle,
    createInspectionBlock(inspectionResult),
    analysisTitle,
    summaryGrid,
    createDetails("执行概览", execution.success ? "成功" : "失败", successBadgeClass, formatJson(execution), true),
    createDetails("修复后的请求摘要", "JSON", "badge-neutral", formatJson(inspectionResult.inspection?.parse || {}), true),
    createDetails("修复后的完整 cURL", "cURL", "badge-neutral", parse.fixedCurl || "无", false),
    createDetails("诊断信息", "诊断", "badge-neutral", formatJson(parse.diagnostics || []), false),
    createDetails("响应 Schema", "Schema", "badge-neutral", formatJson(analysis.schema), true),
    createDetails("断言建议", "Assertions", "badge-neutral", formatJson(analysis.assertions), false),
    createDetails("响应数据", "JSON", "badge-neutral", formatJson(analysis.responseData), false)
  );
  resultRoot.replaceChildren(wrapper);
  latestResultText = formatJson(result);
  copyButton.disabled = false;
  serviceStatus.textContent = execution.success ? "分析成功" : "分析完成";
}
async function postJson(endpoint, payload) {
  logger.info("准备发送接口请求", { endpoint, templateId: payload?.templateId, curl: logger.summarizeCurl?.(payload?.curl) });
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  let responseBody;
  try {
    responseBody = await response.json();
  } catch (error) {
    logger.error("接口返回非 JSON 数据", { endpoint, status: response.status, error: error.message });
    throw new Error("服务返回了非 JSON 数据，无法解析。");
  }
  logger.info("接口请求完成", { endpoint, ok: response.ok, status: response.status, inspection: logger.summarizeInspection?.(responseBody), analysis: logger.summarizeAnalyzeResult?.(responseBody) });
  if (!response.ok) {
    logger.warn("接口请求失败", { endpoint, status: response.status, error: responseBody.error || responseBody.details || "未知错误" });
    throw new Error(responseBody.error || responseBody.details || "请求失败，请检查输入内容。");
  }
  return responseBody;
}
async function inspectCurl(curl) {
  logger.info("开始调用 /api/inspect", { templateId: templateSelect.value, curl: logger.summarizeCurl?.(curl) });
  return postJson("/api/inspect", {
    curl,
    templateId: templateSelect.value,
  });
}
async function analyzeCurl(curl) {
  logger.info("开始调用 /api/analyze", { templateId: templateSelect.value, curl: logger.summarizeCurl?.(curl) });
  return postJson("/api/analyze", {
    curl,
    templateId: templateSelect.value,
  });
}
function assertCryptoAvailable() {
  if (!window.crypto?.subtle || !window.crypto.getRandomValues) {
    throw new Error("当前浏览器不支持 Web Crypto，无法安全载入会话密钥。");
  }
}
async function loadSessionKey() {
  const rawKey = sessionKeyInput.value.trim();
  logger.info("准备载入会话密钥", { inputLength: rawKey.length, cryptoAvailable: Boolean(window.crypto?.subtle && window.crypto.getRandomValues) });
  if (!rawKey) {
    logger.warn("会话密钥载入被阻止：输入为空");
    showMessage(errorMessage, "请输入会话密钥后再载入。");
    sessionKeyInput.focus();
    return;
  }
  try {
    assertCryptoAvailable();
    const encodedKey = new TextEncoder().encode(rawKey);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    sessionCryptoKey = await window.crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    encryptedSessionKey = {
      iv,
      cipherText: await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, sessionCryptoKey, encodedKey),
    };
    logger.info("会话密钥已加密载入", { ivLength: iv.byteLength, cipherTextBytes: encryptedSessionKey.cipherText.byteLength, persisted: false });
    sessionKeyInput.value = "";
    keyStatus.textContent = "已加密载入";
    keyStatus.className = "key-ready";
    showMessage(errorMessage, "");
    showMessage(infoMessage, "会话密钥已用 Web Crypto 加密暂存在内存中，密钥不会被保存。");
  } catch (error) {
    logger.error("会话密钥载入失败", { error: error.message || "未知错误" });
    clearSessionKey();
    showMessage(errorMessage, error.message || "会话密钥载入失败。");
  }
}
function clearSessionKey() {
  logger.info("清除会话密钥内存状态", { hadCryptoKey: Boolean(sessionCryptoKey), hadCipherText: Boolean(encryptedSessionKey) });
  sessionCryptoKey = null;
  encryptedSessionKey = null;
  sessionKeyInput.value = "";
  keyStatus.textContent = "未载入";
  keyStatus.className = "";
}
async function decryptSessionKey() {
  logger.info("准备解密会话密钥", { hasCryptoKey: Boolean(sessionCryptoKey), hasCipherText: Boolean(encryptedSessionKey) });
  if (!sessionCryptoKey || !encryptedSessionKey) {
    logger.warn("会话密钥解密跳过：内存中没有已载入密钥");
    return "";
  }
  try {
    const decrypted = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: encryptedSessionKey.iv },
      sessionCryptoKey,
      encryptedSessionKey.cipherText
    );
    const decoded = new TextDecoder().decode(decrypted);
    logger.info("会话密钥解密成功", { outputLength: decoded.length });
    return decoded;
  } catch (error) {
    logger.error("会话密钥解密失败", { error: error.message || "未知错误" });
    clearSessionKey();
    throw new Error("会话密钥解密失败，请重新载入密钥。");
  }
}
async function prepareCurlForAnalyze(rawCurl) {
  logger.info("准备分析执行用 cURL", { curl: logger.summarizeCurl?.(rawCurl) });
  if (!rawCurl.includes(API_KEY_PLACEHOLDER)) {
    logger.info("cURL 不包含密钥占位符，跳过替换");
    return { curl: rawCurl, sessionKey: "" };
  }
  const sessionKey = await decryptSessionKey();
  if (!sessionKey) {
    logger.warn("cURL 包含密钥占位符，但未载入会话密钥");
    throw new Error("当前 cURL 包含 {{API_KEY}}，请先载入会话密钥。密钥不会被保存。");
  }
  logger.info("密钥占位符已完成临时替换", { placeholderCount: (rawCurl.match(/\{\{API_KEY\}\}/g) || []).length, outputLength: rawCurl.split(API_KEY_PLACEHOLDER).join(sessionKey).length });
  return {
    curl: rawCurl.split(API_KEY_PLACEHOLDER).join(sessionKey),
    sessionKey,
  };
}
function sanitizeSensitiveResult(result, sessionKey) {
  if (!sessionKey) {
    logger.info("结果脱敏跳过：本次请求未使用会话密钥");
    return result;
  }
  try {
    const sanitized = JSON.parse(
      JSON.stringify(result, (key, value) =>
        typeof value === "string" ? value.split(sessionKey).join(API_KEY_PLACEHOLDER) : value
      )
    );
    logger.info("结果脱敏完成", { usedPlaceholder: true, resultSummary: logger.summarizeAnalyzeResult?.(sanitized) });
    return sanitized;
  } catch (error) {
    logger.error("结果脱敏失败，返回原始结果对象", { error: error.message || "未知错误" });
    return result;
  }
}
function readValidatedCurl() {
  const curl = curlInput.value.trim();
  if (!curl) {
    showMessage(errorMessage, "请先输入 cURL 命令。");
    curlInput.focus();
    return "";
  }
  return curl;
}
async function runInspect() {
  const curl = readValidatedCurl();
  if (!curl) return;
  logger.info("用户触发仅参数走查", { templateId: templateSelect.value, curl: logger.summarizeCurl?.(curl) });
  showMessage(errorMessage, "");
  showMessage(infoMessage, "正在调用 POST /api/inspect 进行参数走查...");
  setLoading(true, "inspect");
  serviceStatus.textContent = "参数走查中";
  try {
    const inspection = await inspectCurl(curl);
    inspection.__rawCurl = curl;
    logger.info("参数走查成功", { inspection: logger.summarizeInspection?.(inspection) });
    renderInspection(inspection);
    window.dispatchEvent(new CustomEvent("api-checker:inspect-completed", {
      detail: { curl, templateId: templateSelect.value, inspection },
    }));
    showMessage(infoMessage, "参数走查完成，可展开解析摘要和错误反馈查看细节。");
  } catch (error) {
    logger.error("参数走查失败", { error: error.message || "未知错误" });
    serviceStatus.textContent = "走查失败";
    showMessage(errorMessage, error.message || "参数走查失败，请稍后重试。");
    copyButton.disabled = true;
  } finally {
    setLoading(false, "inspect");
  }
}
analyzeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const rawCurl = readValidatedCurl();
  if (!rawCurl) return;
  logger.info("用户触发完整分析", { templateId: templateSelect.value, curl: logger.summarizeCurl?.(rawCurl) });
  showMessage(errorMessage, "");
  showMessage(infoMessage, "正在调用 POST /api/inspect，随后执行 POST /api/analyze...");
  setLoading(true, "analyze");
  serviceStatus.textContent = "分析中";
  try {
    const inspectionResult = await inspectCurl(rawCurl);
    inspectionResult.__rawCurl = rawCurl;
    logger.info("完整分析前置参数走查完成", { inspection: logger.summarizeInspection?.(inspectionResult) });
    const preparedCurl = await prepareCurlForAnalyze(rawCurl);
    const result = await analyzeCurl(preparedCurl.curl);
    const safeResult = sanitizeSensitiveResult(result, preparedCurl.sessionKey);
    logger.info("完整分析完成", { analysis: logger.summarizeAnalyzeResult?.(safeResult) });
    safeResult.__inspectResult = inspectionResult;
    renderResult(safeResult);
    window.dispatchEvent(new CustomEvent("api-checker:analyze-completed", {
      detail: {
        rawCurl,
        safeCurl: safeResult.parse?.fixedCurl || rawCurl,
        templateId: templateSelect.value,
        result: safeResult,
        inspection: inspectionResult,
      },
    }));
    showMessage(infoMessage, "分析完成：已在执行前替换 {{API_KEY}}，密钥不会被保存。");
  } catch (error) {
    logger.error("完整分析失败", { error: error.message || "未知错误" });
    serviceStatus.textContent = "分析失败";
    showMessage(errorMessage, error.message || "未知错误，请稍后重试。");
    copyButton.disabled = true;
  } finally {
    setLoading(false, "analyze");
  }
});
inspectButton.addEventListener("click", runInspect);
saveKeyButton.addEventListener("click", loadSessionKey);
clearKeyButton.addEventListener("click", () => {
  clearSessionKey();
  showMessage(infoMessage, "会话密钥已从内存中清除。");
});
sampleButton.addEventListener("click", () => {
  curlInput.value = sampleCurls[templateSelect.value] || sampleCurls["generic-http"];
  curlInput.dispatchEvent(new Event("input"));
  curlInput.focus();
});
clearButton.addEventListener("click", () => {
  curlInput.value = "";
  latestResultText = "";
  copyButton.disabled = true;
  serviceStatus.textContent = "待分析";
  showMessage(errorMessage, "");
  showMessage(infoMessage, "");
  curlInput.dispatchEvent(new Event("input"));
  renderEmptyState();
  curlInput.focus();
});
copyButton.addEventListener("click", async () => {
  if (!latestResultText) return;
  try {
    await navigator.clipboard.writeText(latestResultText);
    showMessage(infoMessage, "结果已复制到剪贴板。");
  } catch (error) {
    showMessage(errorMessage, "复制失败，请手动选择结果内容复制。");
  }
});
curlInput.addEventListener("input", () => {
  curlLength.textContent = curlInput.value.length + " 字符";
});
sessionKeyInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    loadSessionKey();
  }
});
window.addEventListener("api-checker:request-loaded", (event) => {
  const detail = event.detail || {};
  if (typeof detail.curl === "string") {
    curlInput.value = detail.curl;
    curlInput.dispatchEvent(new Event("input"));
  }
  if (detail.templateId && templateSelect.querySelector(`option[value="${detail.templateId}"]`)) {
    templateSelect.value = detail.templateId;
  }
  showMessage(errorMessage, "");
  showMessage(infoMessage, "已从项目库加载请求，可继续走查或分析。");
  curlInput.focus();
});
