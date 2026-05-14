window.resultRenderer = (function () {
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

  function getIssueBadgeClass(level) {
    if (level === "error") return "badge-danger";
    if (level === "warning") return "badge-warning";
    return "badge-neutral";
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

  function createInspectionBlock(inspectionResult, curlInput, showMessage, infoMessage) {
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
          if (curlInput) {
            curlInput.value = value;
            curlInput.dispatchEvent(new Event("input"));
            showMessage(infoMessage, "已应用修复建议到 cURL 输入框。");
          }
        },
      }) || document.createDocumentFragment(),
      createDetails("错误反馈", inspectionResult.errorFeedback ? "建议" : "无", "badge-neutral", formatJson(inspectionResult.errorFeedback), false)
    );
    return wrapper;
  }

  function renderInspection(inspectionResult, rootElement, curlInput, showMessage, infoMessage) {
    const wrapper = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "section-title";
    title.textContent = "请求参数分析";
    wrapper.append(title, createInspectionBlock(inspectionResult, curlInput, showMessage, infoMessage));
    rootElement.replaceChildren(wrapper);
    return formatJson(inspectionResult);
  }

  function renderResult(result, rootElement, curlInput, showMessage, infoMessage) {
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
      createInspectionBlock(inspectionResult, curlInput, showMessage, infoMessage),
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
    rootElement.replaceChildren(wrapper);
    return formatJson(result);
  }

  function renderEmptyState(rootElement, emptyText) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";
    emptyState.textContent = emptyText;
    rootElement.replaceChildren(emptyState);
  }

  return { renderInspection, renderResult, renderEmptyState };
})();
