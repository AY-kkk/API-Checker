import express from 'express';
import cors from 'cors';
import path from 'path';
import { getServerConfig } from './config';
import { parseAndFixCurl } from './parser';
import { executeRequest } from './executor';
import { analyzeResponse } from './schemaGenerator';
import { TemplateId, analyzeCurlRequest } from './requestAnalyzer';
import { classifyExecutionError, classifyParameterIssues } from './errorClassifier';
import { createAuthMiddleware } from './middleware/auth';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { redactObjectDeep, redactSensitiveValue } from './security/redactor';
import {
  createHistoryFolder,
  deleteHistoryPath,
  getHistoryTree,
  readHistoryDocument,
  renameHistoryPath,
  saveMarkdownRecord,
  watchHistory,
} from './historyStore';

const app = express();
const serverConfig = getServerConfig();
const PORT = serverConfig.port;
const publicDir = path.resolve(process.cwd(), 'public');
const supportedTemplateIds = new Set<TemplateId>(['generic-http', 'chat-completions']);
const historyClients = new Set<express.Response>();
let historyNotifyTimer: NodeJS.Timeout | null = null;

// Middleware
app.use((req, res, next) => {
  const origin = req.header('origin');
  if (origin && !isRequestOriginAllowed(origin, req)) {
    return res.status(403).json({ success: false, error: '当前 Origin 不允许访问 API Checker。' });
  }
  return next();
});
app.use(cors({
  origin: (origin, callback) => callback(null, !origin || isAllowedOrigin(origin)),
}));
app.use(express.json({ limit: '10mb' })); // Support large JSON payloads
app.use(express.text({ limit: '10mb' })); // Support raw string/curl inputs
app.use(express.static(publicDir));
app.use('/api', createAuthMiddleware({
  enabled: serverConfig.authEnabled,
  token: serverConfig.authToken,
}));
app.use('/api/analyze', createRateLimitMiddleware(serverConfig.analyzeRateLimit));

// --- API Endpoints ---

function isAllowedOrigin(origin: string): boolean {
  if (serverConfig.allowedOrigins.length === 0) {
    return false;
  }
  return serverConfig.allowedOrigins.includes(origin);
}

function isRequestOriginAllowed(origin: string, req: express.Request): boolean {
  if (isAllowedOrigin(origin)) return true;

  try {
    const originHost = new URL(origin).host;
    return originHost === req.header('host');
  } catch {
    return false;
  }
}

function notifyHistoryClients() {
  if (historyNotifyTimer) clearTimeout(historyNotifyTimer);
  historyNotifyTimer = setTimeout(() => {
    const payload = `data: ${JSON.stringify({ type: 'history_changed', timestamp: new Date().toISOString() })}\n\n`;
    historyClients.forEach((client) => client.write(payload));
  }, 100);
}

function getRequestPath(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function sendHistoryError(res: express.Response, error: unknown) {
  const message = error instanceof Error ? error.message : '历史记录操作失败。';
  return res.status(400).json({ success: false, error: redactSensitiveValue(message) });
}

function resolveTemplateId(value: unknown): TemplateId | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  if (typeof value === 'string' && supportedTemplateIds.has(value as TemplateId)) {
    return value as TemplateId;
  }

  throw new Error('Invalid templateId. Supported values: generic-http, chat-completions.');
}

/**
 * POST /api/inspect
 * Body: { curl: "...", templateId?: "generic-http" | "chat-completions" }
 *
 * 仅做 cURL 参数走查，不发起真实网络请求。
 */
app.post('/api/inspect', (req, res) => {
  try {
    const { curl, templateId } = req.body;

    if (!curl || typeof curl !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid "curl" in request body.' });
    }

    const inspection = analyzeCurlRequest(curl, resolveTemplateId(templateId));
    const errorFeedback = classifyParameterIssues(inspection);

    return res.json({
      success: true,
      inspection,
      errorFeedback,
    });
  } catch (error: any) {
    console.error('Inspect API Error:', redactObjectDeep(error));
    const statusCode = error.message?.startsWith('Invalid templateId') ? 400 : 500;
    return res.status(statusCode).json({
      success: false,
      error: statusCode === 400 ? error.message : 'Internal server error during inspection.',
      details: redactSensitiveValue(error.message || ''),
    });
  }
});

app.get('/api/history/tree', async (_req, res) => {
  try {
    return res.json({ success: true, history: await getHistoryTree() });
  } catch (error) {
    return sendHistoryError(res, error);
  }
});

app.post('/api/history/folders', async (req, res) => {
  try {
    const folder = await createHistoryFolder(getRequestPath(req.body?.parentPath), req.body?.name);
    notifyHistoryClients();
    return res.json({ success: true, folder, history: await getHistoryTree() });
  } catch (error) {
    return sendHistoryError(res, error);
  }
});

app.patch('/api/history/folders', async (req, res) => {
  try {
    const folder = await renameHistoryPath(getRequestPath(req.body?.path), req.body?.name);
    notifyHistoryClients();
    return res.json({ success: true, folder, history: await getHistoryTree() });
  } catch (error) {
    return sendHistoryError(res, error);
  }
});

app.delete('/api/history/folders', async (req, res) => {
  try {
    const result = await deleteHistoryPath(getRequestPath(req.body?.path));
    notifyHistoryClients();
    return res.json({ success: true, result, history: await getHistoryTree() });
  } catch (error) {
    return sendHistoryError(res, error);
  }
});

app.post('/api/history/save', async (req, res) => {
  try {
    const document = await saveMarkdownRecord(req.body || {});
    notifyHistoryClients();
    return res.json({ success: true, document, history: await getHistoryTree() });
  } catch (error) {
    return sendHistoryError(res, error);
  }
});

app.get('/api/history/document', async (req, res) => {
  try {
    const document = await readHistoryDocument(getRequestPath(req.query.path));
    return res.json({ success: true, document });
  } catch (error) {
    return sendHistoryError(res, error);
  }
});

app.get('/api/history/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);
  historyClients.add(res);
  const heartbeat = setInterval(() => {
    res.write(`data: ${JSON.stringify({ type: 'heartbeat', timestamp: new Date().toISOString() })}\n\n`);
  }, 30000);
  req.on('close', () => {
    clearInterval(heartbeat);
    historyClients.delete(res);
  });
});

/**
 * POST /api/analyze
 * Body: { curl: "...", templateId?: "generic-http" | "chat-completions" }
 * 
 * Takes a potentially broken cURL string, fixes it, executes it, 
 * and returns the full analysis (fixed curl, response data, schema, assertions).
 */
app.post('/api/analyze', async (req, res) => {
  try {
    const { curl, templateId } = req.body;
    
    if (!curl || typeof curl !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid "curl" in request body.' });
    }

    // Step 1: Parse and Fix
    const parseResult = parseAndFixCurl(curl);
    const inspection = analyzeCurlRequest(curl, resolveTemplateId(templateId));
    const parameterFeedback = classifyParameterIssues(inspection);
    
    if (!parseResult.requestOptions.url) {
      return res.status(400).json({ 
        error: 'Failed to extract URL from the provided cURL.',
        diagnostics: parseResult.diagnostics,
        inspection,
        errorFeedback: parameterFeedback,
      });
    }

    // Step 2: Execute Request
    const execResult = await executeRequest(parseResult.requestOptions);
    const errorFeedback = classifyExecutionError(execResult, inspection);

    // Step 3: Analyze Response
    let analysis = null;
    if (execResult.data) {
       analysis = analyzeResponse(execResult.data);
    }

    // Return aggregated results
    return res.json({
      success: true,
      parse: {
        isValidOriginal: parseResult.isValid,
        fixedCurl: parseResult.fixedCurl,
        diagnostics: parseResult.diagnostics,
      },
      execution: {
        success: execResult.success,
        statusCode: execResult.statusCode,
        durationMs: execResult.durationMs,
        error: execResult.error,
        headers: execResult.headers,
      },
      inspection,
      errorFeedback,
      analysis: analysis ? {
        schema: analysis.schema,
        assertions: analysis.assertions,
        // Optional: only return a snippet of the data if it's too large, 
        // but for MVP returning full data is fine.
        responseData: analysis.cleanedData 
      } : null
    });

  } catch (error: any) {
    console.error('API Error:', redactObjectDeep(error));
    return res.status(500).json({ 
      success: false, 
      error: 'Internal server error during analysis.',
      details: redactSensitiveValue(error.message || '')
    });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`API Checker Backend running on http://localhost:${PORT}`);
  console.log(`Test endpoint: POST http://localhost:${PORT}/api/analyze`);
  console.log(`Inspect endpoint: POST http://localhost:${PORT}/api/inspect`);
  console.log(`History endpoint: GET http://localhost:${PORT}/api/history/tree`);
  watchHistory(notifyHistoryClients).catch((error) => {
    console.error('History watcher failed:', error);
  });
});
