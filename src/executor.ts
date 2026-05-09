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
