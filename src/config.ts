export interface ServerConfig {
  port: number;
  authToken?: string;
  authEnabled: boolean;
  allowedOrigins: string[];
  analyzeRateLimit: {
    windowMs: number;
    maxRequests: number;
  };
}

const DEFAULT_PORT = 3000;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_ANALYZE_RATE_LIMIT_MAX = 30;

export function getServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const authToken = readOptionalString(env.API_CHECKER_AUTH_TOKEN);
  const isProduction = env.NODE_ENV === 'production';

  if (isProduction && !authToken) {
    throw new Error('生产环境必须配置 API_CHECKER_AUTH_TOKEN。');
  }

  return {
    port: readPositiveInteger(env.PORT, DEFAULT_PORT),
    authToken,
    authEnabled: Boolean(authToken),
    allowedOrigins: readCsvList(env.ALLOWED_ORIGINS),
    analyzeRateLimit: {
      windowMs: readPositiveInteger(env.ANALYZE_RATE_LIMIT_WINDOW_MS, DEFAULT_RATE_LIMIT_WINDOW_MS),
      maxRequests: readPositiveInteger(env.ANALYZE_RATE_LIMIT_MAX, DEFAULT_ANALYZE_RATE_LIMIT_MAX),
    },
  };
}

function readOptionalString(value: string | undefined): string | undefined {
  const normalizedValue = value?.trim();
  return normalizedValue || undefined;
}

function readCsvList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function readPositiveInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsedValue = Number(value);
  if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
    throw new Error(`环境变量必须是正整数，当前值：${value}`);
  }
  return parsedValue;
}
