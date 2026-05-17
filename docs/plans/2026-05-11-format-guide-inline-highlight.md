# 修复建议模块内联标注 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 为修复建议模块提供原始命令展示、问题标注和一键应用修复能力，优先实现高准确性标注与可交互编辑。

**Architecture:** 后端在参数分析阶段补充可选的 `highlight` 与 `fixSuggestion` 字段，前端渲染层根据这些字段生成可编辑的高亮视图，并保留原始命令与修改历史。无法精确定位的问题由前端生成“缺失参数提示块”。

**Tech Stack:** TypeScript、Express、原生 DOM、CSS、JSON 响应、前端事件交互。

---

### Task 1: 补充 Issue 高亮与修复建议字段

**Files:**
- Modify: `/Users/bytedance/Desktop/字节实习/postman/src/requestAnalyzer.ts`

**Step 1: 写出新增类型定义**

```ts
export type HighlightType = 'syntax' | 'missing' | 'logic';
export interface IssueHighlight {
  start: number;
  end: number;
  type: HighlightType;
  target: 'curl';
}
export interface FixSuggestion {
  type: 'replace' | 'insert';
  target: 'curl';
  start?: number;
  end?: number;
  text: string;
  reason?: string;
}
```

**Step 2: 将字段挂到 ParameterIssue**

```ts
export interface ParameterIssue {
  // existing fields...
  highlight?: IssueHighlight;
  fixSuggestion?: FixSuggestion;
}
```

**Step 3: 为常见问题生成 highlight**

```ts
const location = findCurlRange(rawCurl, 'url', urlValue);
if (location) issue.highlight = { start: location.start, end: location.end, type: 'syntax', target: 'curl' };
```

**Step 4: 为缺失参数生成 fixSuggestion**

```ts
issue.fixSuggestion = {
  type: 'insert',
  target: 'curl',
  text: `-H 'Content-Type: application/json'`,
  reason: 'JSON 请求体建议补充 Content-Type',
};
```

**Step 5: 运行测试与构建**

Run: `npm run build`
Expected: PASS

---

### Task 2: 重构修复建议渲染组件

**Files:**
- Modify: `/Users/bytedance/Desktop/字节实习/postman/public/formatGuide.js`

**Step 1: 新增渲染入口与参数**

```js
function createFormatFixGuide(issues, options) {
  const { rawCurl, fixedCurl, onApply } = options || {};
}
```

**Step 2: 渲染原始命令与高亮层**

```js
const original = document.createElement('pre');
original.className = 'fix-original';
original.textContent = rawCurl || '';
```

**Step 3: 根据 highlight 渲染标注**

```js
const marks = buildHighlights(rawCurl, issues);
const marked = document.createElement('div');
marked.className = 'fix-highlight';
marked.innerHTML = marks;
```

**Step 4: 增加交互**

```js
mark.addEventListener('click', () => focusEditorAtRange(...));
applyButton.addEventListener('click', () => onApply?.(fixedCurl || rawCurl));
```

**Step 5: 运行前端自检**

Run: `node --check public/formatGuide.js`
Expected: PASS

---

### Task 3: 可选 UI 样式与无障碍支持

**Files:**
- Modify: `/Users/bytedance/Desktop/字节实习/postman/public/styles.css` 或
- Create: `/Users/bytedance/Desktop/字节实习/postman/public/formatGuide.css`

**Step 1: 样式红色标注**

```css
.fix-mark.syntax { text-decoration: underline wavy #FF0000; }
.fix-mark.missing { background: rgba(255, 0, 0, 0.12); }
```

**Step 2: 无障碍与聚焦**

```css
.fix-mark:focus-visible { outline: 2px solid #FF0000; }
```

**Step 3: 验证单文件行数限制**

Run: `wc -l public/styles.css public/formatGuide.css`
Expected: 单文件 < 500 行

---

### Task 4: 集成验证与手动测试

**Files:**
- Modify: `/Users/bytedance/Desktop/字节实习/postman/public/app.js`（如需传递 rawCurl / fixedCurl / onApply）

**Step 1: 接入新参数**

```js
window.formatGuide?.createFormatFixGuide(issues, {
  rawCurl: curl,
  fixedCurl: inspectionResult?.inspection?.fixedCurl || '',
  onApply: (value) => { curlInput.value = value; curlInput.dispatchEvent(new Event('input')); }
});
```

**Step 2: 构建 + 测试**

Run: `npm run build`
Expected: PASS

Run: `npm test -- --runInBand`
Expected: PASS

**Step 3: 手动验证**

- 粘贴错误 cURL，验证红色标注与提示信息。
- 点击标注区域，编辑器定位正确。
- 点击“应用修复”，cURL 输入框更新。
- 500ms 内完成渲染。

