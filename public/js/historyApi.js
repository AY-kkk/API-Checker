window.historyApi = (function () {
  async function requestJson(endpoint, options = {}) {
    const response = await fetch(endpoint, {
      headers: { "Content-Type": "application/json" },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const payload = await response.json();
    if (!response.ok || payload.success === false) {
      throw new Error(payload.error || "请求历史接口调用失败。");
    }
    return payload;
  }

  async function loadTree() {
    return requestJson("/api/history/tree");
  }

  async function openDocument(documentPath) {
    return requestJson(`/api/history/document?path=${encodeURIComponent(documentPath)}`);
  }

  async function createFolder(parentPath, name) {
    return requestJson("/api/history/folders", {
      method: "POST",
      body: { parentPath, name },
    });
  }

  async function renameTarget(path, name) {
    return requestJson("/api/history/folders", {
      method: "PATCH",
      body: { path, name },
    });
  }

  async function deleteTarget(path) {
    return requestJson("/api/history/folders", { method: "DELETE", body: { path } });
  }

  async function saveAnalyzeResult(detail, activeFolderPath, sessionId) {
    return requestJson("/api/history/save", {
      method: "POST",
      body: { ...detail, folderPath: activeFolderPath, sessionId },
    });
  }

  return { requestJson, loadTree, openDocument, createFolder, renameTarget, deleteTarget, saveAnalyzeResult };
})();
