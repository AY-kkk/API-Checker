window.contextMenu = (function () {
  let menuButtons = [];
  let menuFrame = 0;

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function positionContextMenu(event, menuElement) {
    if (menuFrame) cancelAnimationFrame(menuFrame);
    menuElement.hidden = true;
    menuElement.style.left = `${event.clientX}px`;
    menuElement.style.top = `${event.clientY}px`;
    menuFrame = requestAnimationFrame(() => {
      menuElement.hidden = false;
      menuElement.classList.add("context-menu-visible");
    });
  }

  function hideContextMenu(menuElement, onHide) {
    if (!menuElement || menuElement.hidden) return;
    if (menuFrame) cancelAnimationFrame(menuFrame);
    menuFrame = 0;
    menuElement.classList.remove("context-menu-visible");
    menuElement.hidden = true;
    if (onHide) onHide();
  }

  function updateContextMenu(menuElement, items, onHide) {
    while (menuButtons.length < items.length) {
      const button = createElement("button", "context-menu-item");
      button.type = "button";
      button.addEventListener("click", (event) => {
        const action = event.currentTarget._menuAction;
        hideContextMenu(menuElement, onHide);
        if (typeof action === "function") action();
      });
      menuButtons.push(button);
      menuElement.appendChild(button);
    }
    menuButtons.forEach((button, index) => {
      const item = items[index];
      button.hidden = !item;
      if (!item) return;
      button.textContent = item[0];
      button._menuAction = item[1];
    });
  }

  return { positionContextMenu, hideContextMenu, updateContextMenu };
})();
