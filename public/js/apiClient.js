window.apiClient = (function () {
  const logger = window.debugLogger || console;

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

  async function inspectCurl(curl, templateId) {
    logger.info("开始调用 /api/inspect", { templateId, curl: logger.summarizeCurl?.(curl) });
    return postJson("/api/inspect", { curl, templateId });
  }

  async function analyzeCurl(curl, templateId) {
    logger.info("开始调用 /api/analyze", { templateId, curl: logger.summarizeCurl?.(curl) });
    return postJson("/api/analyze", { curl, templateId });
  }

  return { postJson, inspectCurl, analyzeCurl };
})();
