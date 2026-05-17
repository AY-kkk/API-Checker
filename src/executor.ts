import axios, { AxiosRequestConfig, Method } from 'axios';
import { validateOutboundUrl } from './security/urlPolicy';

export interface ExecutionResult {
  success: boolean;
  statusCode: number;
  durationMs: number;
  headers: Record<string, string>;
  data: any;
  error?: string;
}

export interface ExecutionRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: any;
}

export async function executeRequest(request: ExecutionRequest): Promise<ExecutionResult> {
  const startTime = Date.now();

  try {
    await validateOutboundUrl(request.url);

    const config: AxiosRequestConfig = {
      url: request.url,
      method: request.method as Method,
      headers: request.headers,
      data: request.body,
      maxRedirects: 0,
    };

    const response = await axios(config);
    const durationMs = Date.now() - startTime;

    return {
      success: true,
      statusCode: response.status,
      durationMs,
      headers: response.headers as Record<string, string>,
      data: response.data,
    };
  } catch (error: any) {
    const durationMs = Date.now() - startTime;
    
    if (error.response) {
      // The request was made and the server responded with a status code
      // that falls out of the range of 2xx
      return {
        success: false,
        statusCode: error.response.status,
        durationMs,
        headers: error.response.headers as Record<string, string>,
        data: error.response.data,
        error: error.message,
      };
    } else if (error.request) {
      // The request was made but no response was received
      return {
        success: false,
        statusCode: 0,
        durationMs,
        headers: {},
        data: null,
        error: error.message,
      };
    } else {
      // Something happened in setting up the request that triggered an Error
      return {
        success: false,
        statusCode: 0,
        durationMs,
        headers: {},
        data: null,
        error: error.message,
      };
    }
  }
}
