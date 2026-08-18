const buckets = new Map<string, { count: number; windowStart: number }>();

export function allow(ip: string, limit = 30, windowMs = 60 * 60 * 1000): { allowed: boolean; remaining: number } {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
    return { allowed: true, remaining: limit };
  }
  const now = Date.now();
  let b = buckets.get(ip);
  if (!b || now - b.windowStart >= windowMs) {
    b = { count: 0, windowStart: now };
    buckets.set(ip, b);
  }
  if (b.count >= limit) return { allowed: false, remaining: 0 };
  b.count += 1;
  return { allowed: true, remaining: limit - b.count };
}

export function reset(ip: string): void {
  buckets.delete(ip);
}

export const rateLimit = { allow, reset };
