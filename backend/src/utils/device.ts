import crypto from 'crypto';

export function hashDevice(deviceHash: string, fingerprint?: string): string {
  const raw = `${deviceHash}|${fingerprint || ''}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function normalizeIp(ip?: string): string {
  if (!ip) return '0.0.0.0';
  return ip.replace(/^::ffff:/, '');
}
