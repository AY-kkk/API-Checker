window.historyTree = (function () {
  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function formatTime(value) {
    try {
      return new Date(value).toLocaleString("zh-CN", { hour12: false });
    } catch {
      return "未知时间";
    }
  }

  function nodeMatches(node, searchKeyword) {
    if (!searchKeyword) return true;
    if (`${node.name} ${node.path}`.toLowerCase().includes(searchKeyword)) return true;
    return Array.isArray(node.children) && node.children.some(child => nodeMatches(child, searchKeyword));
  }

  function renderNode(node, depth, options) {
    const { activeFolderPath, selectedDocument, highlightedPath, collapsedFolders, searchKeyword, nodeIndex } = options;
    nodeIndex.set(node.path, node);
    const wrapper = createElement("div", "tree-folder");
    const row = createElement("div", `tree-node ${node.type === "folder" ? "folder-node" : "request-node"}`);
    row.dataset.kind = node.type;
    row.dataset.path = node.path;
    row.style.paddingLeft = `${12 + depth * 14}px`;
    if (node.type === "folder" && node.path === activeFolderPath) row.classList.add("tree-node-active");
    if (node.type === "document" && selectedDocument?.path === node.path) row.classList.add("tree-node-active");
    if (node.path === highlightedPath) row.classList.add("tree-node-highlight");
    const hasChildren = node.type === "folder" && (node.children || []).some(child => nodeMatches(child, searchKeyword));
    const isCollapsed = node.type === "folder" && collapsedFolders.has(node.path);
    row.append(
      createElement("span", "tree-toggle", ""),
      createElement("span", "tree-icon", node.type === "folder" ? "DIR" : "MD"),
      createElement("span", "tree-title", node.name)
    );
    if (node.type === "folder") {
      row.classList.toggle("tree-folder-empty", !hasChildren);
      row.setAttribute("aria-expanded", String(!isCollapsed));
      wrapper.appendChild(row);

      const childrenWrapper = createElement("div", "tree-children");
      if (isCollapsed) childrenWrapper.classList.add("tree-collapsed");
      const childrenInner = createElement("div", "tree-children-inner");
      
      if (node.children) {
        node.children.filter(child => nodeMatches(child, searchKeyword)).forEach((child) => {
          childrenInner.appendChild(renderNode(child, depth + 1, options));
        });
      }
      childrenWrapper.appendChild(childrenInner);
      wrapper.appendChild(childrenWrapper);
    } else {
      if (node.type === "document") row.appendChild(createElement("span", "tree-meta", formatTime(node.updatedAt)));
      wrapper.appendChild(row);
    }
    return wrapper;
  }

  function renderTree(treeElement, nodes, options) {
    treeElement.replaceChildren();
    options.nodeIndex.clear();
    const matchedNodes = nodes.filter(node => nodeMatches(node, options.searchKeyword));
    if (matchedNodes.length === 0) {
      treeElement.appendChild(createElement("div", "sidebar-empty", "暂无请求历史。执行一次分析后会自动保存 .md 文档。"));
      return;
    }
    matchedNodes.forEach((node) => treeElement.appendChild(renderNode(node, 0, options)));
  }

  function scrollToPath(treeElement, path) {
    if (!path) return;
    requestAnimationFrame(() => {
      const row = treeElement?.querySelector(`[data-path="${CSS.escape(path)}"]`);
      row?.scrollIntoView({ block: "nearest" });
    });
  }

  return { renderTree, scrollToPath };
})();
