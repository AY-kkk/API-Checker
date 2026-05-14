(function () {
  const logger = window.debugLogger || console;
  const apiClient = window.apiClient;
  const keyManager = window.keyManager;
  const resultRenderer = window.resultRenderer;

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
  let latestResultText = "";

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

  function readValidatedCurl() {
    const curl = curlInput.value.trim();
    if (!curl) {
      showMessage(errorMessage, "请先输入 cURL 命令。");
      curlInput.focus();
      return "";
    }
    return curl;
  }

  async function handleLoadSessionKey() {
    try {
      await keyManager.loadSessionKey(sessionKeyInput.value.trim());
      sessionKeyInput.value = "";
      keyStatus.textContent = "已加密载入";
      keyStatus.className = "key-ready";
      showMessage(errorMessage, "");
      showMessage(infoMessage, "会话密钥已用 Web Crypto 加密暂存在内存中，密钥不会被保存。");
    } catch (error) {
      showMessage(errorMessage, error.message);
    }
  }

  async function runInspect() {
    const curl = readValidatedCurl();
    if (!curl) return;
    showMessage(errorMessage, "");
    showMessage(infoMessage, "正在调用 POST /api/inspect 进行参数走查...");
    setLoading(true, "inspect");
    serviceStatus.textContent = "参数走查中";
    try {
      const inspection = await apiClient.inspectCurl(curl, templateSelect.value);
      inspection.__rawCurl = curl;
      latestResultText = resultRenderer.renderInspection(inspection, resultRoot, curlInput, showMessage, infoMessage);
      window.dispatchEvent(new CustomEvent("api-checker:inspect-completed", {
        detail: { curl, templateId: templateSelect.value, inspection },
      }));
      copyButton.disabled = false;
      serviceStatus.textContent = inspection.inspection?.valid ? "参数通过" : "参数需修复";
      showMessage(infoMessage, "参数走查完成，可展开解析摘要和错误反馈查看细节。");
    } catch (error) {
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
    showMessage(errorMessage, "");
    showMessage(infoMessage, "正在调用 POST /api/inspect，随后执行 POST /api/analyze...");
    setLoading(true, "analyze");
    serviceStatus.textContent = "分析中";
    try {
      const inspectionResult = await apiClient.inspectCurl(rawCurl, templateSelect.value);
      inspectionResult.__rawCurl = rawCurl;
      
      const preparedCurl = await keyManager.prepareCurlForAnalyze(rawCurl);
      const result = await apiClient.analyzeCurl(preparedCurl.curl, templateSelect.value);
      const safeResult = keyManager.sanitizeSensitiveResult(result, preparedCurl.sessionKey);
      
      safeResult.__inspectResult = inspectionResult;
      latestResultText = resultRenderer.renderResult(safeResult, resultRoot, curlInput, showMessage, infoMessage);
      
      window.dispatchEvent(new CustomEvent("api-checker:analyze-completed", {
        detail: {
          rawCurl,
          safeCurl: safeResult.parse?.fixedCurl || rawCurl,
          templateId: templateSelect.value,
          result: safeResult,
          inspection: inspectionResult,
        },
      }));
      
      copyButton.disabled = false;
      serviceStatus.textContent = safeResult.execution?.success ? "分析成功" : "分析完成";
      showMessage(infoMessage, "分析完成：已在执行前替换 {{API_KEY}}，密钥不会被保存。");
    } catch (error) {
      serviceStatus.textContent = "分析失败";
      showMessage(errorMessage, error.message || "未知错误，请稍后重试。");
      copyButton.disabled = true;
    } finally {
      setLoading(false, "analyze");
    }
  });

  inspectButton.addEventListener("click", runInspect);
  saveKeyButton.addEventListener("click", handleLoadSessionKey);
  clearKeyButton.addEventListener("click", () => {
    keyManager.clearSessionKey();
    sessionKeyInput.value = "";
    keyStatus.textContent = "未载入";
    keyStatus.className = "";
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
    resultRenderer.renderEmptyState(resultRoot, emptyResultText);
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
      handleLoadSessionKey();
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

})();
