import { lookup } from 'dns/promises';
import net from 'net';

const DEFAULT_BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
]);

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

export class UnsafeOutboundUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeOutboundUrlError';
  }
}

export async function validateOutboundUrl(rawUrl: string): Promise<void> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new UnsafeOutboundUrlError('URL 格式不合法，已阻止出站请求。');
  }

  if (!ALLOWED_PROTOCOLS.has(parsedUrl.protocol)) {
    throw new UnsafeOutboundUrlError('仅允许访问 http 或 https URL。');
  }

  const hostname = normalizeHostname(parsedUrl.hostname);
  if (!hostname) {
    throw new UnsafeOutboundUrlError('URL 缺少有效主机名，已阻止出站请求。');
  }

  if (!isAllowedByHostAllowlist(hostname)) {
    throw new UnsafeOutboundUrlError('目标主机不在允许访问的白名单中。');
  }

  if (DEFAULT_BLOCKED_HOSTNAMES.has(hostname)) {
    throw new UnsafeOutboundUrlError('禁止访问本机或云元数据主机。');
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion !== 0) {
    assertSafeIpAddress(hostname);
    return;
  }

  let resolvedAddresses: Array<{ address: string }>;
  try {
    resolvedAddresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new UnsafeOutboundUrlError('目标主机无法解析，已阻止出站请求。');
  }

  if (resolvedAddresses.length === 0) {
    throw new UnsafeOutboundUrlError('目标主机没有可用解析地址，已阻止出站请求。');
  }

  resolvedAddresses.forEach(({ address }) => assertSafeIpAddress(address));
}

function normalizeHostname(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
}

function isAllowedByHostAllowlist(hostname: string): boolean {
  const allowedHosts = parseAllowedHosts(process.env.ALLOW_OUTBOUND_HOSTS);
  if (allowedHosts.length === 0) return true;
  return allowedHosts.some((allowedHost) => {
    if (allowedHost.startsWith('*.')) {
      const suffix = allowedHost.slice(1);
      return hostname.endsWith(suffix);
    }
    return hostname === allowedHost;
  });
}

function parseAllowedHosts(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((host) => normalizeHostname(host.trim()))
    .filter(Boolean);
}

function assertSafeIpAddress(address: string): void {
  const normalizedAddress = normalizeIpv6MappedIpv4(address);
  const ipVersion = net.isIP(normalizedAddress);

  if (ipVersion === 4 && isBlockedIpv4(normalizedAddress)) {
    throw new UnsafeOutboundUrlError(`禁止访问不安全的 IPv4 地址：${normalizedAddress}`);
  }

  if (ipVersion === 6 && isBlockedIpv6(normalizedAddress)) {
    throw new UnsafeOutboundUrlError(`禁止访问不安全的 IPv6 地址：${normalizedAddress}`);
  }

  if (ipVersion === 0) {
    throw new UnsafeOutboundUrlError('目标地址不是有效 IP，已阻止出站请求。');
  }
}

function normalizeIpv6MappedIpv4(address: string): string {
  const mappedPrefix = '::ffff:';
  const normalizedAddress = address.toLowerCase();
  if (!normalizedAddress.startsWith(mappedPrefix)) return address;
  return normalizedAddress.slice(mappedPrefix.length);
}

function isBlockedIpv4(address: string): boolean {
  const parts = address.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }

  const [firstOctet, secondOctet] = parts;
  return (
    firstOctet === 0 ||
    firstOctet === 10 ||
    firstOctet === 127 ||
    firstOctet >= 224 ||
    (firstOctet === 100 && secondOctet >= 64 && secondOctet <= 127) ||
    (firstOctet === 169 && secondOctet === 254) ||
    (firstOctet === 172 && secondOctet >= 16 && secondOctet <= 31) ||
    (firstOctet === 192 && secondOctet === 168) ||
    (firstOctet === 198 && (secondOctet === 18 || secondOctet === 19))
  );
}

function isBlockedIpv6(address: string): boolean {
  const normalizedAddress = address.toLowerCase();
  return (
    normalizedAddress === '::' ||
    normalizedAddress === '::1' ||
    normalizedAddress.startsWith('fc') ||
    normalizedAddress.startsWith('fd') ||
    normalizedAddress.startsWith('fe80:') ||
    normalizedAddress.startsWith('ff')
  );
}
