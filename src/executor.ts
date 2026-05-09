import axios, { AxiosRequestConfig, Method } from 'axios';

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

  const config: AxiosRequestConfig = {
    url: request.url,
    method: request.method as Method,
    headers: request.headers,
    data: request.body,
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
}
