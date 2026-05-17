(function attachDebugLogger() {
  const prefix = "[API Checker]";
  const placeholder = "{{API_KEY}}";

  function now() {
    return new Date().toISOString();
  }

  function redactSecretLikeText(value) {
    if (typeof value !== "string") return value;
    return value
      .replace(/Bearer\s+([^\s'"]+)/gi, "Bearer ***REDACTED***")
      .replace(/(api[_-]?key['"]?\s*[:=]\s*['"]?)([^'",\s]+)/gi, "$1***REDACTED***")
      .replace(/(token['"]?\s*[:=]\s*['"]?)([^'",\s]+)/gi, "$1***REDACTED***");
  }

  function summarizeCurl(curl) {
    const safeCurl = redactSecretLikeText(curl || "");
    return {
      length: safeCurl.length,
      containsPlaceholder: safeCurl.includes(placeholder),
      placeholderCount: (safeCurl.match(/\{\{API_KEY\}\}/g) || []).length,
      preview: safeCurl.slice(0, 180),
    };
  }

  function summarizeInspection(result) {
    const inspection = result?.inspection || {};
    const issues = Array.isArray(inspection.issues) ? inspection.issues : [];
    return {
      success: result?.success,
      valid: inspection.valid,
      template: inspection.template?.id || inspection.template?.name,
      issueCount: issues.length,
      errorCount: issues.filter((issue) => issue.level === "error").length,
      warningCount: issues.filter((issue) => issue.level === "warning").length,
      infoCount: issues.filter((issue) => issue.level === "info").length,
      errorFeedbackType: result?.errorFeedback?.type || null,
    };
  }

  function summarizeAnalyzeResult(result) {
    return {
      success: result?.success,
      statusCode: result?.execution?.statusCode,
      executionSuccess: result?.execution?.success,
      durationMs: result?.execution?.durationMs,
      hasInspection: Boolean(result?.inspection),
      hasAnalysis: Boolean(result?.analysis),
      errorFeedbackType: result?.errorFeedback?.type || null,
    };
  }

  function log(level, message, details) {
    const safeDetails = details === undefined ? "" : details;
    const method = console[level] || console.log;
    method.call(console, `${prefix} ${now()} ${message}`, safeDetails);
  }

  function logStorageFailure(context) {
    const error = context?.error;
    const details = {
      module: context?.module || "unknown",
      operation: context?.operation || "unknown",
      key: context?.key || "unknown",
      errorName: error?.name || "UnknownError",
      errorMessage: error?.message || String(error || "未知错误"),
      storageAvailable: typeof localStorage !== "undefined",
      ...(context?.extra || {}),
    };
    log("warn", "localStorage 操作失败", details);
  }

  window.debugLogger = {
    info: (message, details) => log("info", message, details),
    warn: (message, details) => log("warn", message, details),
    error: (message, details) => log("error", message, details),
    logStorageFailure,
    redactSecretLikeText,
    summarizeCurl,
    summarizeInspection,
    summarizeAnalyzeResult,
  };
})();
