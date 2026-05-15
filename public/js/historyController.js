(function () {
  const logger = window.debugLogger || console;
  const historyApi = window.historyApi;
  const historyTreeRenderer = window.historyTree;
  const contextMenuLogic = window.contextMenu;

  const elements = {
    root: document.querySelector("#workspaceSidebar"),
    tree: document.querySelector("#sidebarTree"),
    resizer: document.querySelector("#sidebarResizer"),
    search: document.querySelector("#sidebarSearchInput"),
    status: document.querySelector("#storageStatus"),
    contextMenu: document.querySelector("#sidebarContextMenu"),
    newFolder: document.querySelector("#newFolderButton"),
    toggleButton: document.querySelector("#toggleSidebarButton"),
    viewer: document.querySelector("#historyViewer"),
    docTitle: document.querySelector("#historyDocTitle"),
    docContent: document.querySelector("#historyDocContent"),
    copyDoc: document.querySelector("#copyHistoryDocButton"),
    exportDoc: document.querySelector("#exportHistoryDocButton"),
    closeDoc: document.querySelector("#closeHistoryDocButton"),
    // Modal
    promptModal: document.querySelector("#promptModal"),
    promptForm: document.querySelector("#promptForm"),
    promptTitle: document.querySelector("#promptTitle"),
    promptMessage: document.querySelector("#promptMessage"),
    promptInput: document.querySelector("#promptInput"),
    promptError: document.querySelector("#promptError"),
    promptCancel: document.querySelector("#promptCancel")
  };

  let nodes = [];
  let activeFolderPath = "";
  let selectedDocument = null;
  let searchKeyword = "";
  let contextTarget = null;
  let nodeIndex = new Map();
  let collapsedFolders = new Set();
  let highlightedPath = "";
  let refreshTimer = 0;

  if (!window.apiCheckerSessionId) {
    window.apiCheckerSessionId = `session_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function showStatus(message, level = "ok") {
    if (!elements.status) return;
    elements.status.textContent = message;
    elements.status.className = `storage-${level}`;
    elements.status.hidden = !message;
  }

  function getParentPath(value = "") {
    const parts = String(value).split("/").filter(Boolean);
    parts.pop();
    return parts.join("/");
  }

  function isSameOrChildPath(path, parentPath) {
    if (!parentPath) return true;
    return path === parentPath || path.startsWith(`${parentPath}/`);
  }

  function expandAncestors(path) {
    let parentPath = getParentPath(path);
    while (parentPath) {
      collapsedFolders.delete(parentPath);
      parentPath = getParentPath(parentPath);
    }
  }

  function showPromptModal(title, message, defaultValue = "", validator = null) {
    return new Promise((resolve) => {
      elements.promptTitle.textContent = title;
      elements.promptMessage.textContent = message;
      elements.promptInput.value = defaultValue;
      elements.promptError.textContent = "";
      elements.promptError.hidden = true;

      const handleCancel = () => {
        cleanup();
        elements.promptModal.close();
        resolve(null);
      };

      const handleSubmit = (event) => {
        event.preventDefault();
        const value = elements.promptInput.value.trim();
        if (validator) {
          const error = validator(value);
          if (error) {
            elements.promptError.textContent = error;
            elements.promptError.hidden = false;
            return;
          }
        }
        cleanup();
        elements.promptModal.close();
        resolve(value);
      };

      const cleanup = () => {
        elements.promptCancel.removeEventListener("click", handleCancel);
        elements.promptForm.removeEventListener("submit", handleSubmit);
      };

      elements.promptCancel.addEventListener("click", handleCancel);
      elements.promptForm.addEventListener("submit", handleSubmit);

      elements.promptModal.showModal();
    });
  }

  function validateFolderName(name) {
    if (!name) return "名称不能为空";
    if (/[\\/:*?"<>|]/.test(name)) return "名称不能包含特殊字符 \\/:*?\"<>|";
    return null;
  }

  function renderTreeWrapper() {
    historyTreeRenderer.renderTree(elements.tree, nodes, {
      activeFolderPath,
      selectedDocument,
      highlightedPath,
      collapsedFolders,
      searchKeyword,
      nodeIndex
    });
  }

  function applyHistoryPayload(payload, options = {}) {
    nodes = payload.history?.nodes || nodes;
    if (options.expandPath) collapsedFolders.delete(options.expandPath);
    if (options.highlightPath) {
      highlightedPath = options.highlightPath;
      expandAncestors(highlightedPath);
    }
    renderTreeWrapper();
    historyTreeRenderer.scrollToPath(elements.tree, options.highlightPath);
  }

  async function loadTree(options = {}) {
    try {
      const payload = await historyApi.loadTree();
      applyHistoryPayload(payload, options);
      showStatus("");
    } catch (error) {
      showStatus(error.message || "请求历史加载失败。", "danger");
      logger.error?.("请求历史加载失败", { error: error.message });
    }
  }

  function scheduleTreeRefresh(options = {}) {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => loadTree(options), 150);
  }

  function getTreeNode(event) {
    return event.target.closest(".tree-node");
  }

  function handleNodeClick(event) {
    const node = getTreeNode(event);
    if (!node || !elements.tree.contains(node)) return;
    const { kind, path } = node.dataset;
    if (kind === "folder") {
      if (event.target.closest(".tree-toggle")) {
        const childrenWrapper = node.nextElementSibling;
        if (collapsedFolders.has(path)) {
          collapsedFolders.delete(path);
          if (childrenWrapper) childrenWrapper.classList.remove("tree-collapsed");
          node.setAttribute("aria-expanded", "true");
        } else {
          collapsedFolders.add(path);
          if (childrenWrapper) childrenWrapper.classList.add("tree-collapsed");
          node.setAttribute("aria-expanded", "false");
        }
        return;
      }
      // Clicked on folder title (make it active)
      const previousActive = elements.tree.querySelector(".tree-node-active.folder-node");
      if (previousActive) previousActive.classList.remove("tree-node-active");
      node.classList.add("tree-node-active");
      
      activeFolderPath = path || "";
      collapsedFolders.delete(activeFolderPath);
      
      const childrenWrapper = node.nextElementSibling;
      if (childrenWrapper) childrenWrapper.classList.remove("tree-collapsed");
      node.setAttribute("aria-expanded", "true");

      showStatus("已选择保存目标文件夹。");
    }
  }

  function handleNodeDoubleClick(event) {
    const node = getTreeNode(event);
    if (!node || !elements.tree.contains(node)) return;
    const { kind, path } = node.dataset;
    if (kind === "document") openDocument(path);
  }

  async function openDocument(documentPath, skipPushState = false) {
    try {
      const payload = await historyApi.openDocument(documentPath);
      selectedDocument = payload.document;
      elements.viewer.hidden = false;
      elements.docTitle.textContent = selectedDocument.name;
      elements.docContent.value = selectedDocument.content;
      
      const previousActive = elements.tree.querySelector(".tree-node-active.request-node");
      if (previousActive) previousActive.classList.remove("tree-node-active");
      const currentActive = elements.tree.querySelector(`[data-path="${CSS.escape(documentPath)}"]`);
      if (currentActive) currentActive.classList.add("tree-node-active");
      
      showStatus("Markdown 文档已打开。");

      if (!skipPushState) {
        const url = new URL(window.location);
        url.searchParams.set("doc", documentPath);
        window.history.pushState({ path: documentPath }, "", url.toString());
      }
    } catch (error) {
      showStatus(error.message || "文档打开失败。", "danger");
    }
  }

  async function createFolder(parentPath = activeFolderPath) {
    const name = await showPromptModal("新建文件夹", "将在当前选中的目录下创建新文件夹。", "新项目", validateFolderName);
    if (!name) return;
    try {
      const payload = await historyApi.createFolder(parentPath, name);
      activeFolderPath = payload.folder?.path || parentPath || "";
      applyHistoryPayload(payload, { highlightPath: activeFolderPath, expandPath: parentPath || "" });
      showStatus("文件夹已创建。");
    } catch (error) {
      showStatus(error.message || "文件夹创建失败。", "danger");
    }
  }

  async function renameTarget(target) {
    const name = await showPromptModal("重命名", "请输入新的名称。", target.name || "", validateFolderName);
    if (!name) return;
    try {
      const payload = await historyApi.renameTarget(target.path, name);
      if (activeFolderPath === target.path) activeFolderPath = payload.folder?.path || activeFolderPath;
      if (selectedDocument?.path === target.path) selectedDocument.path = payload.folder?.path || selectedDocument.path;
      applyHistoryPayload(payload, { highlightPath: payload.folder?.path });
      showStatus("重命名完成。");
    } catch (error) {
      showStatus(error.message || "重命名失败。", "danger");
    }
  }

  async function deleteTarget(target) {
    if (!confirm(`确定删除“${target.name}”吗？`)) return;
    try {
      const payload = await historyApi.deleteTarget(target.path);
      if (selectedDocument?.path && isSameOrChildPath(selectedDocument.path, target.path)) closeDocument();
      if (activeFolderPath && isSameOrChildPath(activeFolderPath, target.path)) activeFolderPath = getParentPath(target.path);
      collapsedFolders.delete(target.path);
      applyHistoryPayload(payload, { highlightPath: activeFolderPath });
      showStatus("删除完成。");
    } catch (error) {
      showStatus(error.message || "删除失败。", "danger");
    }
  }

  async function copyDocument(target = selectedDocument) {
    if (!target) return;
    try {
      const document = target.content ? target : (await historyApi.openDocument(target.path)).document;
      await navigator.clipboard.writeText(document.content || "");
      showStatus("文档内容已复制。");
    } catch (error) {
      showStatus("复制失败，请手动复制。", "warning");
    }
  }

  async function exportDocument(target = selectedDocument) {
    if (!target) return;
    try {
      const doc = target.content ? target : (await historyApi.openDocument(target.path)).document;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([doc.content || ""], { type: "text/markdown" }));
      link.download = doc.name || "request-history.md";
      link.click();
      URL.revokeObjectURL(link.href);
      showStatus("Markdown 文档已导出。");
    } catch (error) {
      showStatus(error.message || "导出失败。", "danger");
    }
  }

  function closeDocument(skipPushState = false) {
    selectedDocument = null;
    elements.viewer.hidden = true;
    elements.docTitle.textContent = "未选择文档";
    elements.docContent.value = "";
    
    const previousActive = elements.tree.querySelector(".tree-node-active.request-node");
    if (previousActive) previousActive.classList.remove("tree-node-active");

    if (!skipPushState) {
      const url = new URL(window.location);
      url.searchParams.delete("doc");
      window.history.pushState(null, "", url.toString());
    }
  }

  function showContextMenu(event) {
    const row = getTreeNode(event);
    event.preventDefault();
    event.stopPropagation();
    if (!row || !elements.tree.contains(row)) {
      contextTarget = { type: "folder", name: "请求历史", path: "" };
      contextMenuLogic.updateContextMenu(elements.contextMenu, [["新建根文件夹", () => createFolder("")]], () => { contextTarget = null; });
      contextMenuLogic.positionContextMenu(event, elements.contextMenu);
      return;
    }
    const { kind, path } = row.dataset;
    contextTarget = nodeIndex.get(path);
    if (!contextTarget) return;
    const items = kind === "folder" ? getFolderMenu(contextTarget) : getDocumentMenu(contextTarget);
    contextMenuLogic.updateContextMenu(elements.contextMenu, items, () => { contextTarget = null; });
    contextMenuLogic.positionContextMenu(event, elements.contextMenu);
  }

  function getFolderMenu(target) {
    return [
      ["设为保存目录", () => { activeFolderPath = target.path; collapsedFolders.delete(target.path); renderTreeWrapper(); }],
      ["新建子文件夹", () => createFolder(target.path)],
      ["重命名", () => renameTarget(target)],
      ["删除", () => deleteTarget(target)],
    ];
  }

  function getDocumentMenu(target) {
    return [
      ["打开", () => openDocument(target.path)],
      ["复制内容", () => copyDocument(target)],
      ["导出 .md", () => exportDocument(target)],
      ["重命名", () => renameTarget(target)],
      ["删除", () => deleteTarget(target)],
    ];
  }

  async function saveAnalyzeResult(detail) {
    try {
      const payload = await historyApi.saveAnalyzeResult(detail, activeFolderPath, window.apiCheckerSessionId);
      selectedDocument = payload.document;
      applyHistoryPayload(payload, { highlightPath: payload.document?.path, expandPath: getParentPath(payload.document?.path || "") });
      showStatus(`已自动保存：${payload.document?.name || ".md 文档"}`);
    } catch (error) {
      showStatus(error.message || "Markdown 自动保存失败。", "danger");
    }
  }

  function bindResize() {
    let resizing = false;
    elements.resizer?.addEventListener("pointerdown", () => {
      resizing = true;
      document.body.classList.add("is-resizing-sidebar");
    });
    window.addEventListener("pointermove", (event) => {
      if (!resizing) return;
      document.documentElement.style.setProperty("--sidebar-width", `${Math.min(400, Math.max(200, event.clientX))}px`);
    });
    window.addEventListener("pointerup", () => {
      resizing = false;
      document.body.classList.remove("is-resizing-sidebar");
    });
  }

  function toggleSidebar() {
    if (!elements.root) return;
    const collapsed = elements.root.classList.toggle("sidebar-collapsed");
    if (elements.toggleButton) {
      elements.toggleButton.textContent = collapsed ? "展开" : "收起";
      elements.toggleButton.setAttribute("aria-expanded", String(!collapsed));
    }
  }

  function connectHistoryEvents() {
    try {
      const source = new EventSource("/api/history/events");
      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data || "{}");
          if (payload.type === "heartbeat") return;
        } catch {
          // Ignore malformed event payloads and refresh defensively.
        }
        scheduleTreeRefresh({ highlightPath: highlightedPath });
      };
    } catch (error) {
      logger.warn?.("当前浏览器不支持请求历史事件流。", { error: error.message });
    }
  }

  function bindEvents() {
    elements.tree?.addEventListener("click", handleNodeClick);
    elements.tree?.addEventListener("dblclick", handleNodeDoubleClick);
    elements.tree?.addEventListener("contextmenu", showContextMenu);
    elements.newFolder?.addEventListener("click", () => createFolder(activeFolderPath));
    elements.search?.addEventListener("input", () => {
      searchKeyword = elements.search.value.trim().toLowerCase();
      renderTreeWrapper();
    });
    elements.toggleButton?.addEventListener("click", toggleSidebar);
    elements.closeDoc?.addEventListener("click", closeDocument);
    elements.copyDoc?.addEventListener("click", () => copyDocument());
    elements.exportDoc?.addEventListener("click", () => exportDocument());
    window.addEventListener("api-checker:analyze-completed", (event) => saveAnalyzeResult(event.detail || {}));
    document.addEventListener("click", (event) => {
      if (!elements.contextMenu?.contains(event.target)) contextMenuLogic.hideContextMenu(elements.contextMenu, () => { contextTarget = null; });
    });
    window.addEventListener("popstate", () => {
      const docPath = new URLSearchParams(window.location.search).get("doc");
      if (docPath) openDocument(docPath, true);
      else closeDocument(true);
    });
    bindResize();
  }

  async function init() {
    if (!elements.root || !elements.tree) return;
    bindEvents();
    
    const initialDoc = new URLSearchParams(window.location.search).get("doc");
    if (initialDoc) {
      expandAncestors(initialDoc);
      highlightedPath = initialDoc;
    }
    
    await loadTree();
    connectHistoryEvents();
    
    if (initialDoc) {
      openDocument(initialDoc, true);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
