const SENSITIVE_KEYS = ['api_key', 'access_token', 'secret', 'token', 'authorization'];
const REDACTED_VALUE = '{{API_KEY}}';

export function redactSensitiveValue(str: string): string {
  if (typeof str !== 'string') return str;

  let redactedStr = str;

  // Redact Bearer token pattern
  redactedStr = redactedStr.replace(/(Bearer\s+)[^\s"']+/, `$1${REDACTED_VALUE}`);

  // Redact common key=value patterns in query strings or body
  SENSITIVE_KEYS.forEach(key => {
    // Matches: key=value, key="value", key:'value'
    const regex = new RegExp(`(${key}\\s*=\\s*)["']?[^&"'\n\r]+["']?`, 'gi');
    redactedStr = redactedStr.replace(regex, `$1${REDACTED_VALUE}`);
  });

  return redactedStr;
}

export function redactObjectDeep(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return redactSensitiveValue(obj);
  if (typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map(item => redactObjectDeep(item));
  }

  const redactedObj: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    const lowerKey = key.toLowerCase();
    
    // Check if the key itself is sensitive
    const isSensitiveKey = SENSITIVE_KEYS.some(k => lowerKey.includes(k));
    
    if (isSensitiveKey && typeof value === 'string') {
      // Handle the case where the value might have a Bearer prefix
      if (value.startsWith('Bearer ')) {
        redactedObj[key] = `Bearer ${REDACTED_VALUE}`;
      } else {
        redactedObj[key] = REDACTED_VALUE;
      }
    } else {
      redactedObj[key] = redactObjectDeep(value);
    }
  }

  return redactedObj;
}
