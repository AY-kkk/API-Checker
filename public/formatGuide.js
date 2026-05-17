(function attachFormatGuide() {
  const HISTORY_KEY = "apiCheckerFormatGuideHistoryV1";
  const MAX_HISTORY_RECORDS = 20;
  let historyRecords = loadHistoryRecords();
  let historyStorageWarning = "";
  const historyRenderers = [];

  function formatValue(value) {
    if (value === undefined || value === null) return "无";
    if (typeof value === "string") return value;
    try {
      return JSON.stringify(value, null, 2);
    } catch (error) {
      return "示例序列化失败";
    }
  }

  function appendField(parent, label, value, className) {
    const row = document.createElement("div");
    const title = document.createElement("strong");
    const body = document.createElement("pre");
    row.className = className || "fix-field";
    title.textContent = label;
    body.textContent = formatValue(value);
    row.append(title, body);
    parent.appendChild(row);
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function redactCommand(value) {
    return String(value || "")
      .replace(/Bearer\s+([^\s'"]+)/gi, "Bearer {{API_KEY}}")
      .replace(/(api[_-]?key['"]?\s*[:=]\s*['"]?)([^'",\s}]+)/gi, "$1{{API_KEY}}")
      .replace(/(token['"]?\s*[:=]\s*['"]?)([^'",\s}]+)/gi, "$1{{API_KEY}}");
  }

  function summarizeCommand(value) {
    const compact = redactCommand(value).replace(/\s+/g, " ").trim();
    return compact.length > 180 ? `${compact.slice(0, 180)}...` : compact;
  }

  function getSafeHistoryCount() {
    try {
      return Array.isArray(historyRecords) ? historyRecords.length : 0;
    } catch {
      return 0;
    }
  }

  function logStorageFailure(operation, error, extra) {
    window.debugLogger.logStorageFailure({
      module: "formatGuide",
      operation,
      key: HISTORY_KEY,
      error,
      extra: {
        historyCount: getSafeHistoryCount(),
        ...extra,
      },
    });
  }

  function loadHistoryRecords() {
    try {
      const rawValue = localStorage.getItem(HISTORY_KEY) || "[]";
      const parsed = JSON.parse(rawValue);
      return Array.isArray(parsed) ? parsed.slice(-MAX_HISTORY_RECORDS) : [];
    } catch (error) {
      logStorageFailure("read-history", error);
      return [];
    }
  }

  function persistHistoryRecords() {
    try {
      const payload = JSON.stringify(historyRecords.slice(-MAX_HISTORY_RECORDS));
      localStorage.setItem(HISTORY_KEY, payload);
      historyStorageWarning = "";
    } catch (error) {
      historyStorageWarning = "修改历史无法持久化，请检查浏览器隐私模式或站点存储权限。";
      logStorageFailure("write-history", error, {
        attemptedRecordCount: historyRecords.length,
        attemptedPayloadBytes: JSON.stringify(historyRecords.slice(-MAX_HISTORY_RECORDS)).length,
      });
    }
  }

  function saveHistoryRecord(reason, beforeValue, afterValue) {
    historyRecords.push({
      time: new Date().toLocaleString("zh-CN", { hour12: false }),
      reason,
      before: summarizeCommand(beforeValue),
      after: summarizeCommand(afterValue),
    });
    historyRecords = historyRecords.slice(-MAX_HISTORY_RECORDS);
    persistHistoryRecords();
    historyRenderers.forEach((renderHistory) => renderHistory());
  }

  function normalizeHighlights(rawCurl, issues) {
    if (!rawCurl) return [];
    return (Array.isArray(issues) ? issues : [])
      .map((issue, index) => ({ issue, index, highlight: issue.highlight }))
      .filter(({ highlight }) => highlight && Number.isInteger(highlight.start) && Number.isInteger(highlight.end))
      .map(({ issue, index, highlight }) => ({
        issue,
        index,
        start: Math.max(0, Math.min(rawCurl.length, highlight.start)),
        end: Math.max(0, Math.min(rawCurl.length, highlight.end)),
        type: highlight.type || "logic",
      }))
      .filter((mark) => mark.start <= mark.end)
      .sort((left, right) => left.start - right.start || right.end - left.end);
  }

  function renderHighlightedCommand(rawCurl, issues, onSelectIssue) {
    const pre = document.createElement("pre");
    pre.className = "fix-command-view";
    pre.setAttribute("aria-label", "带问题标注的原始 cURL 命令");
    if (!rawCurl) {
      pre.textContent = "暂无原始命令。";
      return pre;
    }
    let cursor = 0;
    const html = [];
    normalizeHighlights(rawCurl, issues).forEach((mark) => {
      if (mark.start < cursor) return;
      html.push(escapeHtml(rawCurl.slice(cursor, mark.start)));
      const text = rawCurl.slice(mark.start, mark.end) || "缺失参数";
      html.push(
        `<button type="button" class="fix-mark fix-mark-${mark.type}" data-issue-index="${mark.index}" ` +
        `aria-label="问题标注：${escapeHtml(mark.issue.message || mark.issue.parameter)}">` +
        `${escapeHtml(text)}</button>`
      );
      cursor = mark.end;
    });
    html.push(escapeHtml(rawCurl.slice(cursor)));
    pre.innerHTML = html.join("");
    pre.querySelectorAll(".fix-mark").forEach((mark) => {
      mark.addEventListener("click", () => onSelectIssue(Number(mark.dataset.issueIndex)));
    });
    return pre;
  }

  function createEditor(rawCurl) {
    const editor = document.createElement("textarea");
    editor.className = "fix-command-editor";
    editor.value = rawCurl || "";
    editor.setAttribute("aria-label", "可编辑的 cURL 命令");
    return editor;
  }

  function applySuggestion(rawCurl, issue) {
    const suggestion = issue?.fixSuggestion;
    if (!suggestion) return rawCurl;
    const start = Number.isInteger(suggestion.start) ? suggestion.start : rawCurl.length;
    const end = Number.isInteger(suggestion.end) ? suggestion.end : start;
    if (suggestion.type === "replace") {
      return rawCurl.slice(0, start) + suggestion.text + rawCurl.slice(end);
    }
    return rawCurl.slice(0, start) + suggestion.text + rawCurl.slice(start);
  }

  function createHistoryPanel() {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    const list = document.createElement("ol");
    const renderHistory = () => {
      list.replaceChildren();
      if (historyStorageWarning) {
        const warning = document.createElement("li");
        warning.className = "fix-history-warning";
        warning.textContent = historyStorageWarning;
        list.appendChild(warning);
      }
      historyRecords.slice(-5).forEach((record) => {
        const item = document.createElement("li");
        item.textContent = `${record.time}：${record.reason}；前：${record.before || "无"}；后：${record.after || "无"}`;
        list.appendChild(item);
      });
      if (list.children.length === 0) {
        const item = document.createElement("li");
        item.textContent = "暂无修改历史。若你清除了浏览器缓存或站点数据，历史记录会被清空。";
        list.appendChild(item);
      }
    };
    details.className = "fix-history";
    summary.textContent = "查看修改历史";
    renderHistory();
    historyRenderers.push(renderHistory);
    details.append(summary, list);
    return details;
  }

  function createMissingBlock(issue, editor, rawCurl) {
    const block = document.createElement("div");
    const title = document.createElement("strong");
    const description = document.createElement("p");
    const apply = document.createElement("button");
    block.className = "missing-fix-block";
    title.textContent = `缺失或需补充：${issue.parameter || "未知参数"}`;
    description.textContent = `${issue.requirement || issue.message} 示例：${formatValue(issue.example)}`;
    apply.type = "button";
    apply.textContent = "应用该修复";
    apply.addEventListener("click", () => {
      const beforeValue = editor.value || rawCurl;
      const nextValue = applySuggestion(editor.value || rawCurl, issue);
      saveHistoryRecord(issue.fixSuggestion?.reason || issue.message || "应用修复", beforeValue, nextValue);
      editor.value = nextValue;
      editor.dispatchEvent(new Event("input"));
    });
    block.append(title, description, apply);
    return block;
  }

  function createFormatFixGuide(issues, options = {}) {
    const rawCurl = options.rawCurl || "";
    const fixedCurl = options.fixedCurl || "";
    const onApply = typeof options.onApply === "function" ? options.onApply : null;
    const section = document.createElement("section");
    const title = document.createElement("h4");
    const description = document.createElement("p");
    const list = document.createElement("div");
    const editor = createEditor(rawCurl);
    section.className = "format-guide";
    title.textContent = "格式问题修复建议";
    description.textContent = "保留原始命令并标注问题位置，红色波浪线表示语法问题，红色背景表示缺失参数。";
    list.className = "format-guide-list";
    section.append(title, description);
    if (rawCurl) {
      const toolbar = document.createElement("div");
      const applyAll = document.createElement("button");
      toolbar.className = "fix-toolbar";
      applyAll.type = "button";
      applyAll.textContent = "应用修复";
      applyAll.addEventListener("click", () => {
        const beforeValue = editor.value;
        let nextValue = fixedCurl || editor.value;
        (Array.isArray(issues) ? issues : []).forEach((issue) => {
          nextValue = applySuggestion(nextValue, issue);
        });
        saveHistoryRecord("一键应用修复建议", beforeValue, nextValue);
        editor.value = nextValue;
        onApply?.(nextValue);
      });
      toolbar.appendChild(applyAll);
      section.append(renderHighlightedCommand(rawCurl, issues, (index) => {
        const issue = issues[index];
        editor.focus();
        if (issue?.highlight) editor.setSelectionRange(issue.highlight.start, issue.highlight.end);
      }), editor, toolbar, createHistoryPanel());
    }
    section.appendChild(list);

    if (!Array.isArray(issues) || issues.length === 0) {
      const empty = document.createElement("div");
      empty.className = "issue-empty";
      empty.textContent = "未发现格式问题。";
      list.appendChild(empty);
      return section;
    }

    issues.forEach((issue) => {
      const card = document.createElement("article");
      const header = document.createElement("div");
      const name = document.createElement("strong");
      const level = document.createElement("span");
      const message = document.createElement("p");
      card.className = "fix-card issue-" + issue.level;
      header.className = "issue-header";
      name.textContent = issue.parameter || "未知参数";
      level.className = "badge " + (issue.level === "error" ? "badge-danger" : issue.level === "warning" ? "badge-warning" : "badge-neutral");
      level.textContent = issue.level || "info";
      message.textContent = issue.message || "无问题描述。";
      header.append(name, level);
      card.append(header, message);
      appendField(card, "具体位置", issue.location || "未知位置");
      appendField(card, "格式要求", issue.requirement || "无格式要求");
      appendField(card, "符合规范的示例", issue.example);
      if (issue.fixSuggestion?.reason) appendField(card, "修正方式", issue.fixSuggestion.reason);
      if (issue.highlight?.type === "missing") card.appendChild(createMissingBlock(issue, editor, rawCurl));
      if (issue.docsUrl) {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        const docs = document.createElement("p");
        summary.textContent = "查看详细说明";
        docs.textContent = issue.docsUrl;
        details.append(summary, docs);
        card.appendChild(details);
      }
      list.appendChild(card);
    });

    return section;
  }

  window.formatGuide = { createFormatFixGuide };
})();
