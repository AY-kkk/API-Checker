(function attachHistorySidebar() {
  const logger = window.debugLogger || console;
  const elements = {};
  let nodes = [];
  let activeFolderPath = "";
  let selectedDocument = null;
  let searchKeyword = "";
  let contextTarget = null;
  let nodeIndex = new Map();
  let collapsedFolders = new Set();
  let highlightedPath = "";
  let menuButtons = [];
  let menuFrame = 0;
  let refreshTimer = 0;

  if (!window.apiCheckerSessionId) {
    window.apiCheckerSessionId = `session_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function qs(selector) {
    return document.querySelector(selector);
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function bindElements() {
    elements.root = qs("#workspaceSidebar");
    elements.tree = qs("#sidebarTree");
    elements.resizer = qs("#sidebarResizer");
    elements.search = qs("#sidebarSearchInput");
    elements.status = qs("#storageStatus");
    elements.contextMenu = qs("#sidebarContextMenu");
    elements.newFolder = qs("#newFolderButton");
    elements.refresh = qs("#refreshHistoryButton");
    elements.toggleButton = qs("#toggleSidebarButton");
    elements.viewer = qs("#historyViewer");
    elements.docTitle = qs("#historyDocTitle");
    elements.docContent = qs("#historyDocContent");
    elements.copyDoc = qs("#copyHistoryDocButton");
    elements.exportDoc = qs("#exportHistoryDocButton");
    elements.closeDoc = qs("#closeHistoryDocButton");
  }

  function showStatus(message, level = "ok") {
    if (!elements.status) return;
    elements.status.textContent = message;
    elements.status.className = `storage-${level}`;
    elements.status.hidden = !message;
  }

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

  function scrollToPath(path) {
    if (!path) return;
    requestAnimationFrame(() => {
      const row = elements.tree?.querySelector(`[data-path="${CSS.escape(path)}"]`);
      row?.scrollIntoView({ block: "nearest" });
    });
  }

  function applyHistoryPayload(payload, options = {}) {
    nodes = payload.history?.nodes || nodes;
    if (options.expandPath) collapsedFolders.delete(options.expandPath);
    if (options.highlightPath) {
      highlightedPath = options.highlightPath;
      expandAncestors(highlightedPath);
    }
    renderTree();
    scrollToPath(options.highlightPath);
  }

  async function loadTree(options = {}) {
    try {
      const payload = await requestJson("/api/history/tree");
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

  function nodeMatches(node) {
    if (!searchKeyword) return true;
    if (`${node.name} ${node.path}`.toLowerCase().includes(searchKeyword)) return true;
    return Array.isArray(node.children) && node.children.some(nodeMatches);
  }

  function renderTree() {
    elements.tree.replaceChildren();
    nodeIndex = new Map();
    const matchedNodes = nodes.filter(nodeMatches);
    if (matchedNodes.length === 0) {
      elements.tree.appendChild(createElement("div", "sidebar-empty", "暂无请求历史。执行一次分析后会自动保存 .md 文档。"));
      return;
    }
    matchedNodes.forEach((node) => elements.tree.appendChild(renderNode(node, 0)));
  }

  function renderNode(node, depth) {
    nodeIndex.set(node.path, node);
    const wrapper = createElement("div", "tree-folder");
    const row = createElement("div", `tree-node ${node.type === "folder" ? "folder-node" : "request-node"}`);
    row.dataset.kind = node.type;
    row.dataset.path = node.path;
    row.style.paddingLeft = `${12 + depth * 14}px`;
    if (node.type === "folder" && node.path === activeFolderPath) row.classList.add("tree-node-active");
    if (node.type === "document" && selectedDocument?.path === node.path) row.classList.add("tree-node-active");
    if (node.path === highlightedPath) row.classList.add("tree-node-highlight");
    const hasChildren = node.type === "folder" && (node.children || []).some(nodeMatches);
    const isCollapsed = node.type === "folder" && collapsedFolders.has(node.path);
    row.append(
      createElement("span", "tree-toggle", node.type === "folder" ? (isCollapsed ? ">" : "v") : ""),
      createElement("span", "tree-icon", node.type === "folder" ? "DIR" : "MD"),
      createElement("span", "tree-title", node.name)
    );
    if (node.type === "folder") {
      row.classList.toggle("tree-folder-empty", !hasChildren);
      row.setAttribute("aria-expanded", String(!isCollapsed));
    }
    if (node.type === "document") row.appendChild(createElement("span", "tree-meta", formatTime(node.updatedAt)));
    wrapper.appendChild(row);
    if (node.type === "folder" && !isCollapsed) {
      (node.children || []).filter(nodeMatches).forEach((child) => wrapper.appendChild(renderNode(child, depth + 1)));
    }
    return wrapper;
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
        if (collapsedFolders.has(path)) collapsedFolders.delete(path);
        else collapsedFolders.add(path);
        renderTree();
        return;
      }
      activeFolderPath = path || "";
      collapsedFolders.delete(activeFolderPath);
      renderTree();
      showStatus("已选择保存目标文件夹。");
    }
  }

  function handleNodeDoubleClick(event) {
    const node = getTreeNode(event);
    if (!node || !elements.tree.contains(node)) return;
    const { kind, path } = node.dataset;
    if (kind === "document") openDocument(path);
  }

  async function openDocument(documentPath) {
    try {
      const payload = await requestJson(`/api/history/document?path=${encodeURIComponent(documentPath)}`);
      selectedDocument = payload.document;
      elements.viewer.hidden = false;
      elements.docTitle.textContent = selectedDocument.name;
      elements.docContent.value = selectedDocument.content;
      renderTree();
      showStatus("Markdown 文档已打开。");
    } catch (error) {
      showStatus(error.message || "文档打开失败。", "danger");
    }
  }

  async function createFolder(parentPath = activeFolderPath) {
    const name = prompt("请输入文件夹名称", "新项目");
    if (!name || !name.trim()) return;
    try {
      const payload = await requestJson("/api/history/folders", {
        method: "POST",
        body: { parentPath, name: name.trim() },
      });
      activeFolderPath = payload.folder?.path || parentPath || "";
      applyHistoryPayload(payload, { highlightPath: activeFolderPath, expandPath: parentPath || "" });
      showStatus("文件夹已创建。");
    } catch (error) {
      showStatus(error.message || "文件夹创建失败。", "danger");
    }
  }

  async function renameTarget(target) {
    const name = prompt("请输入新名称", target.name || "");
    if (!name || !name.trim()) return;
    try {
      const payload = await requestJson("/api/history/folders", {
        method: "PATCH",
        body: { path: target.path, name: name.trim() },
      });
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
      const payload = await requestJson("/api/history/folders", { method: "DELETE", body: { path: target.path } });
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
      const document = target.content ? target : (await requestJson(`/api/history/document?path=${encodeURIComponent(target.path)}`)).document;
      await navigator.clipboard.writeText(document.content || "");
      showStatus("文档内容已复制。");
    } catch (error) {
      showStatus("复制失败，请手动复制。", "warning");
    }
  }

  async function exportDocument(target = selectedDocument) {
    if (!target) return;
    try {
      const doc = target.content ? target : (await requestJson(`/api/history/document?path=${encodeURIComponent(target.path)}`)).document;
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

  function closeDocument() {
    selectedDocument = null;
    elements.viewer.hidden = true;
    elements.docTitle.textContent = "未选择文档";
    elements.docContent.value = "";
    renderTree();
  }

  function showContextMenu(event) {
    const row = getTreeNode(event);
    event.preventDefault();
    event.stopPropagation();
    if (!row || !elements.tree.contains(row)) {
      contextTarget = { type: "folder", name: "请求历史", path: "" };
      updateContextMenu([["新建根文件夹", () => createFolder("")], ["刷新", () => loadTree()]]);
      positionContextMenu(event);
      return;
    }
    const { kind, path } = row.dataset;
    contextTarget = nodeIndex.get(path);
    if (!contextTarget) return;
    const items = kind === "folder" ? getFolderMenu(contextTarget) : getDocumentMenu(contextTarget);
    updateContextMenu(items);
    positionContextMenu(event);
  }

  function positionContextMenu(event) {
    if (menuFrame) cancelAnimationFrame(menuFrame);
    elements.contextMenu.hidden = true;
    elements.contextMenu.style.left = `${event.clientX}px`;
    elements.contextMenu.style.top = `${event.clientY}px`;
    menuFrame = requestAnimationFrame(() => {
      elements.contextMenu.hidden = false;
      elements.contextMenu.classList.add("context-menu-visible");
    });
  }

  function getFolderMenu(target) {
    return [
      ["设为保存目录", () => { activeFolderPath = target.path; collapsedFolders.delete(target.path); renderTree(); }],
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

  function updateContextMenu(items) {
    while (menuButtons.length < items.length) {
      const button = createElement("button", "context-menu-item");
      button.type = "button";
      button.addEventListener("click", handleMenuButtonClick);
      menuButtons.push(button);
      elements.contextMenu.appendChild(button);
    }
    menuButtons.forEach((button, index) => {
      const item = items[index];
      button.hidden = !item;
      if (!item) return;
      button.textContent = item[0];
      button._menuAction = item[1];
    });
  }

  function handleMenuButtonClick(event) {
    const action = event.currentTarget._menuAction;
    hideContextMenu();
    if (typeof action === "function") action();
  }

  function hideContextMenu() {
    if (!elements.contextMenu || elements.contextMenu.hidden) return;
    if (menuFrame) cancelAnimationFrame(menuFrame);
    menuFrame = 0;
    elements.contextMenu.classList.remove("context-menu-visible");
    elements.contextMenu.hidden = true;
    contextTarget = null;
  }

  async function saveAnalyzeResult(detail) {
    try {
      const payload = await requestJson("/api/history/save", {
        method: "POST",
        body: { ...detail, folderPath: activeFolderPath, sessionId: window.apiCheckerSessionId },
      });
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

  function logSidebarToggle(stage, detail = {}) {
    console.log("[sidebar:toggle]", stage, {
      timestamp: new Date().toISOString(),
      collapsed: elements.root?.classList.contains("sidebar-collapsed"),
      buttonText: elements.toggleButton?.textContent,
      ariaExpanded: elements.toggleButton?.getAttribute("aria-expanded"),
      sidebarWidth: elements.root?.getBoundingClientRect().width,
      ...detail,
    });
  }

  function toggleSidebar(event) {
    logSidebarToggle("click:start", {
      eventType: event?.type,
      pointerType: event?.pointerType || "unknown",
    });
    const collapsedBefore = elements.root.classList.contains("sidebar-collapsed");
    const collapsed = elements.root.classList.toggle("sidebar-collapsed");
    elements.toggleButton.textContent = collapsed ? "展开" : "收起";
    elements.toggleButton.setAttribute("aria-expanded", String(!collapsed));
    logSidebarToggle("click:after-state-update", {
      collapsedBefore,
      collapsedAfter: collapsed,
      nextButtonText: elements.toggleButton.textContent,
    });
    requestAnimationFrame(() => {
      logSidebarToggle("render:next-frame", {
        collapsedAfter: elements.root.classList.contains("sidebar-collapsed"),
      });
    });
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
      source.onerror = () => logger.warn?.("请求历史事件流暂不可用，保留手动刷新。");
    } catch (error) {
      logger.warn?.("当前浏览器不支持请求历史事件流。", { error: error.message });
    }
  }

  function formatTime(value) {
    try {
      return new Date(value).toLocaleString("zh-CN", { hour12: false });
    } catch {
      return "未知时间";
    }
  }

  function bindEvents() {
    elements.tree?.addEventListener("click", handleNodeClick);
    elements.tree?.addEventListener("dblclick", handleNodeDoubleClick);
    elements.tree?.addEventListener("contextmenu", showContextMenu);
    elements.newFolder?.addEventListener("click", () => createFolder(activeFolderPath));
    elements.refresh?.addEventListener("click", loadTree);
    elements.search?.addEventListener("input", () => {
      searchKeyword = elements.search.value.trim().toLowerCase();
      renderTree();
    });
    elements.toggleButton?.addEventListener("click", toggleSidebar);
    elements.closeDoc?.addEventListener("click", closeDocument);
    elements.copyDoc?.addEventListener("click", () => copyDocument());
    elements.exportDoc?.addEventListener("click", () => exportDocument());
    window.addEventListener("api-checker:analyze-completed", (event) => saveAnalyzeResult(event.detail || {}));
    document.addEventListener("click", (event) => {
      if (!elements.contextMenu?.contains(event.target)) hideContextMenu();
    });
    bindResize();
  }

  async function init() {
    bindElements();
    if (!elements.root || !elements.tree) return;
    bindEvents();
    await loadTree();
    connectHistoryEvents();
  }

  document.addEventListener("DOMContentLoaded", init);
  window.historySidebar = { refresh: loadTree, openDocument };
})();
