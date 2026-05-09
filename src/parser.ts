import { parseArgsStringToArgv } from 'string-argv';
import { fixJsonString } from './utils/jsonRepair';

export interface ParseResult {
  isValid: boolean;
  originalCurl: string;
  fixedCurl: string;
  requestOptions: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: string | object;
  };
  diagnostics: string[];
}

export function parseAndFixCurl(rawCurl: string): ParseResult {
  const result: ParseResult = {
    isValid: true,
    originalCurl: rawCurl,
    fixedCurl: '',
    requestOptions: {
      method: 'GET', // default
      url: '',
      headers: {},
    },
    diagnostics: [],
  };

  // 预处理：去掉多行末尾的反斜杠和换行符，合并为单行
  let cleanCurl = rawCurl.replace(/\\\n/g, ' ').replace(/\n/g, ' ');
  
  // 简单处理尾部截断的引号（针对最简单情况）
  // 复杂的截断在 Task 4 处理，这里先满足基本测试
  let openQuote = false;
  let quoteChar = '';
  for (let i = 0; i < cleanCurl.length; i++) {
      if (cleanCurl[i] === "'" || cleanCurl[i] === '"') {
          if (!openQuote) {
              openQuote = true;
              quoteChar = cleanCurl[i];
          } else if (quoteChar === cleanCurl[i]) {
              openQuote = false;
          }
      }
  }
  if (openQuote) {
      cleanCurl += quoteChar;
  }

  // 解析参数
  const argsArray = parseArgsStringToArgv(cleanCurl);
  
  // 提取 URL (通常以 http 开头)
  const urlArg = argsArray.find(arg => arg.startsWith('http'));
  if (urlArg) {
    result.requestOptions.url = urlArg;
  }

  // 提取参数
  let dataInput: string | undefined;
  for (let i = 0; i < argsArray.length; i++) {
    const arg = argsArray[i];
    if (arg === '-X' || arg === '--request') {
      result.requestOptions.method = argsArray[i + 1]?.toUpperCase();
    } else if (arg === '-H' || arg === '--header') {
      const h = argsArray[i + 1];
      if (h) {
        const splitIndex = h.indexOf(':');
        if (splitIndex > -1) {
          const key = h.substring(0, splitIndex).trim();
          const value = h.substring(splitIndex + 1).trim();
          result.requestOptions.headers[key] = value;
        }
      }
    } else if (arg === '-d' || arg === '--data' || arg === '--data-raw') {
      dataInput = argsArray[i + 1];
    }
  }

  // 提取 Body 并修复
  if (dataInput !== undefined) {
    // 默认如果携带 data，method 没有被指定则为 POST
    if (result.requestOptions.method === 'GET') {
       result.requestOptions.method = 'POST';
    }

    const dataStr = String(dataInput);
    
    // 如果是 JSON content-type 尝试修复
    const isJson = Object.entries(result.requestOptions.headers).some(
      ([k, v]) => k.toLowerCase() === 'content-type' && v.toLowerCase().includes('application/json')
    );

    if (isJson) {
      const repairResult = fixJsonString(dataStr);
      if (!repairResult.isValid) {
        result.isValid = false;
        result.diagnostics.push(...repairResult.diagnostics);
      }
      
      try {
        result.requestOptions.body = JSON.parse(repairResult.fixedJson);
      } catch (e) {
        result.requestOptions.body = repairResult.fixedJson;
      }
      
      // 生成修复后的 curl
      result.fixedCurl = rebuildCurl(result.requestOptions);
    } else {
      result.requestOptions.body = dataStr;
      result.fixedCurl = rebuildCurl(result.requestOptions);
    }
  } else {
    result.fixedCurl = rebuildCurl(result.requestOptions);
  }

  return result;
}

function rebuildCurl(options: ParseResult['requestOptions']): string {
  let curl = `curl -X ${options.method} '${options.url}'`;
  
  for (const [key, value] of Object.entries(options.headers)) {
    curl += ` -H '${key}: ${value}'`;
  }

  if (options.body) {
    const bodyStr = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    // 处理 body 中的单引号转义
    const escapedBody = bodyStr.replace(/'/g, "'\\''");
    curl += ` -d '${escapedBody}'`;
  }

  return curl;
}
