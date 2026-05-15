import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { parseAndFixCurl } from './parser';
import { redactObjectDeep } from './security/redactor';

export type HistoryNodeType = 'folder' | 'document';

export interface HistoryNode {
  type: HistoryNodeType;
  name: string;
  path: string;
  updatedAt: string;
  children?: HistoryNode[];
}

export interface HistorySaveInput {
  folderPath?: string;
  sessionId?: string;
  rawCurl?: string;
  safeCurl?: string;
  templateId?: string;
  result?: any;
  inspection?: any;
}

export interface HistoryWatcher {
  close: () => void;
}

const HISTORY_ROOT = path.resolve(process.cwd(), 'data/request-history');
const SESSION_ROOT = path.join(HISTORY_ROOT, '.sessions');
const MAX_NAME_LENGTH = 80;
const MAX_UNIQUE_ATTEMPTS = 100;

function toPosix(value: string): string {
  return value.split(path.sep).join('/');
}

function sanitizeName(value: unknown, fallback: string): string {
  const rawName = String(value || fallback).trim();
  const cleaned = rawName
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, MAX_NAME_LENGTH);
  return cleaned || fallback;
}

function assertSafeRelativePath(relativePath = ''): string {
  const normalized = path.posix.normalize(String(relativePath || '').replace(/\\/g, '/'));
  if (normalized === '.' || normalized === '') return '';
  if (normalized.startsWith('../') || normalized.includes('/../') || path.isAbsolute(normalized)) {
    throw new Error('路径不合法，禁止访问历史目录之外的文件。');
  }
  if (normalized.split('/').some((part) => !part || part.startsWith('.'))) {
    throw new Error('路径不合法，禁止访问隐藏目录或空路径片段。');
  }
  return normalized;
}

function resolveHistoryPath(relativePath = ''): string {
  const safeRelativePath = assertSafeRelativePath(relativePath);
  const targetPath = path.resolve(HISTORY_ROOT, safeRelativePath);
  if (!targetPath.startsWith(HISTORY_ROOT)) {
    throw new Error('路径不合法，禁止访问历史目录之外的文件。');
  }
  return targetPath;
}

async function ensureRoot(): Promise<void> {
  await fsp.mkdir(SESSION_ROOT, { recursive: true });
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fsp.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function createUniqueDirectory(parentPath: string, preferredName: string) {
  const baseName = sanitizeName(preferredName, '新文件夹');
  for (let index = 0; index < MAX_UNIQUE_ATTEMPTS; index += 1) {
    const folderName = index === 0 ? baseName : sanitizeName(`${baseName}-${index}`, '新文件夹');
    const folderPath = toPosix(path.join(parentPath, folderName));
    const absolutePath = resolveHistoryPath(folderPath);
    if (await pathExists(absolutePath)) continue;
    await fsp.mkdir(absolutePath, { recursive: false });
    return { path: folderPath, name: folderName };
  }
  throw new Error('无法创建文件夹：同名目录过多，请换一个名称。');
}

async function atomicWrite(filePath: string, content: string): Promise<void> {
  await fsp.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tempPath, content, 'utf8');
  await fsp.rename(tempPath, filePath);
}

function stringifyMarkdownValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return '无';
  if (typeof value === 'string') return value;
  return `\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;
}

function extractParse(input: HistorySaveInput) {
  return input.inspection?.inspection?.parse || input.result?.inspection?.parse || {};
}

function getRequestInfo(input: HistorySaveInput) {
  const curl = input.safeCurl || input.rawCurl || '';
  const parsedCurl = curl ? parseAndFixCurl(curl) : null;
  const parse = extractParse(input);
  const options = parsedCurl?.requestOptions;
  return {
    timestamp: new Date().toISOString(),
    method: String(options?.method || parse.method || 'GET').toUpperCase(),
    url: String(options?.url || parse.url || ''),
    headers: options?.headers || parse.headerNames || {},
    body: options?.body ?? '无',
  };
}

function getResponseInfo(input: HistorySaveInput) {
  const execution = input.result?.execution || {};
  const analysis = input.result?.analysis || {};
  return {
    status: execution.statusCode || '未返回',
    responseHeaders: execution.headers || {},
    responseBody: analysis.responseData ?? execution.data ?? input.result ?? {},
  };
}

function getEndpointSummary(url: string): string {
  try {
    const parsedUrl = new URL(url);
    return sanitizeName(parsedUrl.pathname.replace(/^\/+/, '') || parsedUrl.hostname, 'endpoint');
  } catch {
    return sanitizeName(url || 'endpoint', 'endpoint');
  }
}

function createMarkdownBlock(input: HistorySaveInput): string {
  const redactedInput = redactObjectDeep(input);
  const request = getRequestInfo(redactedInput);
  const response = getResponseInfo(redactedInput);
  return [
    `## 请求`,
    `- 时间: ${request.timestamp}`,
    `- 方法: ${request.method}`,
    `- URL: ${request.url || '未识别 URL'}`,
    `- 头信息: ${stringifyMarkdownValue(request.headers)}`,
    `- 请求体: ${stringifyMarkdownValue(request.body)}`,
    '',
    `## 响应`,
    `- 状态码: ${response.status}`,
    `- 响应头: ${stringifyMarkdownValue(response.responseHeaders)}`,
    `- 响应体: ${stringifyMarkdownValue(response.responseBody)}`,
    '',
    '---',
    '',
  ].join('\n');
}

function createDocumentName(input: HistorySaveInput): string {
  const request = getRequestInfo(input);
  const timestamp = request.timestamp.replace(/[:.]/g, '-');
  return `${timestamp}_${request.method}_${getEndpointSummary(request.url)}.md`;
}

function getSessionFilePath(sessionId: string): string {
  return path.join(SESSION_ROOT, `${sanitizeName(sessionId, 'session')}.json`);
}

async function getSessionDocumentPath(sessionId?: string): Promise<string | null> {
  if (!sessionId) return null;
  try {
    const content = await fsp.readFile(getSessionFilePath(sessionId), 'utf8');
    const parsed = JSON.parse(content);
    if (typeof parsed.documentPath !== 'string') return null;
    resolveHistoryPath(parsed.documentPath);
    return parsed.documentPath;
  } catch {
    return null;
  }
}

async function setSessionDocumentPath(sessionId: string | undefined, documentPath: string): Promise<void> {
  if (!sessionId) return;
  await atomicWrite(getSessionFilePath(sessionId), JSON.stringify({ documentPath }, null, 2));
}

async function scanDirectory(relativePath = ''): Promise<HistoryNode[]> {
  await ensureRoot();
  const directoryPath = resolveHistoryPath(relativePath);
  const entries = await fsp.readdir(directoryPath, { withFileTypes: true });
  const nodes: Array<HistoryNode | null> = await Promise.all(entries.filter((entry) => !entry.name.startsWith('.')).map(async (entry) => {
    const childRelativePath = toPosix(path.join(relativePath, entry.name));
    const childPath = resolveHistoryPath(childRelativePath);
    const stat = await fsp.stat(childPath);
    const base = { name: entry.name, path: childRelativePath, updatedAt: stat.mtime.toISOString() };
    if (entry.isDirectory()) {
      return { ...base, type: 'folder' as const, children: await scanDirectory(childRelativePath) };
    }
    if (entry.isFile() && entry.name.endsWith('.md')) {
      return { ...base, type: 'document' as const };
    }
    return null;
  }));
  return nodes.filter((node): node is HistoryNode => node !== null).sort((left, right) => {
    if (left.type !== right.type) return left.type === 'folder' ? -1 : 1;
    return right.updatedAt.localeCompare(left.updatedAt);
  });
}

async function listWatchDirectories(relativePath = ''): Promise<string[]> {
  const directoryPath = resolveHistoryPath(relativePath);
  const entries = await fsp.readdir(directoryPath, { withFileTypes: true });
  const childDirectories = await Promise.all(entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => listWatchDirectories(toPosix(path.join(relativePath, entry.name)))));
  return [directoryPath, ...childDirectories.flat()];
}

async function createManualWatcher(onChange: () => void): Promise<HistoryWatcher> {
  const watchers = new Map<string, fs.FSWatcher>();
  let refreshTimer: NodeJS.Timeout | null = null;

  const rebuild = async () => {
    try {
      const directories = await listWatchDirectories();
      directories.forEach((directoryPath) => {
        if (watchers.has(directoryPath)) return;
        watchers.set(directoryPath, fs.watch(directoryPath, () => {
          onChange();
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(rebuild, 250);
        }));
      });
      Array.from(watchers.keys()).forEach((directoryPath) => {
        if (directories.includes(directoryPath)) return;
        watchers.get(directoryPath)?.close();
        watchers.delete(directoryPath);
      });
    } catch {
      onChange();
    }
  };

  await rebuild();
  return {
    close: () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      watchers.forEach((watcher) => watcher.close());
      watchers.clear();
    },
  };
}

export async function getHistoryTree() {
  return { root: HISTORY_ROOT, nodes: await scanDirectory() };
}

function validateSafeName(name: unknown): string {
  const nameStr = typeof name === 'string' ? name.trim() : '';
  if (!nameStr) {
    throw new Error('名称不能为空');
  }
  if (/[\\/:*?"<>|]/.test(nameStr)) {
    throw new Error('名称包含非法字符');
  }
  if (nameStr === '.' || nameStr === '..') {
    throw new Error('非法的文件夹名称');
  }
  return nameStr;
}

export async function createHistoryFolder(parentPath: string | undefined, name: unknown) {
  const safeName = validateSafeName(name);
  await ensureRoot();
  const safeParentPath = assertSafeRelativePath(parentPath || '');
  await fsp.mkdir(resolveHistoryPath(safeParentPath), { recursive: true });
  return createUniqueDirectory(safeParentPath, safeName);
}

export async function renameHistoryPath(oldRelativePath: string | undefined, newName: unknown) {
  const safeNewName = validateSafeName(newName);
  await ensureRoot();
  const oldSafePath = assertSafeRelativePath(oldRelativePath);
  const parentRelativePath = path.dirname(oldSafePath);
  
  const oldAbsPath = resolveHistoryPath(oldSafePath);
  try {
    await fsp.access(oldAbsPath);
  } catch {
    throw new Error('目标路径不存在');
  }

  const isDirectory = (await fsp.stat(oldAbsPath)).isDirectory();
  let finalNewName = safeNewName;
  if (!isDirectory && !finalNewName.endsWith('.md')) {
    finalNewName += '.md';
  }

  let newRelativePath = parentRelativePath === '.' ? finalNewName : path.join(parentRelativePath, finalNewName);
  let newAbsPath = resolveHistoryPath(newRelativePath);

  let counter = 1;
  while (true) {
    try {
      await fsp.access(newAbsPath);
      // exists
      const nameWithoutExt = isDirectory ? finalNewName : path.basename(finalNewName, '.md');
      const ext = isDirectory ? '' : '.md';
      const tryName = `${nameWithoutExt} (${counter})${ext}`;
      newRelativePath = parentRelativePath === '.' ? tryName : path.join(parentRelativePath, tryName);
      newAbsPath = resolveHistoryPath(newRelativePath);
      counter++;
    } catch {
      break;
    }
  }

  await fsp.rename(oldAbsPath, newAbsPath);
  return { folder: { path: newRelativePath } };
}

export async function deleteHistoryPath(relativePath: string) {
  await ensureRoot();
  const safePath = assertSafeRelativePath(relativePath);
  await fsp.rm(resolveHistoryPath(safePath), { recursive: true, force: false });
  return { path: safePath };
}

export async function readHistoryDocument(relativePath: string) {
  await ensureRoot();
  const safePath = assertSafeRelativePath(relativePath);
  if (!safePath.endsWith('.md')) throw new Error('只能读取 Markdown 文档。');
  const content = await fsp.readFile(resolveHistoryPath(safePath), 'utf8');
  return { path: safePath, name: path.posix.basename(safePath), content };
}

export async function saveMarkdownRecord(input: HistorySaveInput) {
  await ensureRoot();
  const folderPath = assertSafeRelativePath(input.folderPath || '');
  await fsp.mkdir(resolveHistoryPath(folderPath), { recursive: true });
  let documentPath = await getSessionDocumentPath(input.sessionId);
  if (!documentPath) {
    documentPath = toPosix(path.join(folderPath, createDocumentName(input)));
    await setSessionDocumentPath(input.sessionId, documentPath);
  }
  const targetPath = resolveHistoryPath(documentPath);
  let existing = '';
  try {
    existing = await fsp.readFile(targetPath, 'utf8');
  } catch (error: any) {
    if (error.code !== 'ENOENT') throw error;
  }
  const content = `${existing}${existing ? '\n' : ''}${createMarkdownBlock(input)}`;
  await atomicWrite(targetPath, content);
  return { path: documentPath, name: path.posix.basename(documentPath), content };
}

export async function watchHistory(onChange: () => void): Promise<HistoryWatcher> {
  await ensureRoot();
  try {
    return fs.watch(HISTORY_ROOT, { recursive: true }, () => onChange());
  } catch {
    return createManualWatcher(onChange);
  }
}
