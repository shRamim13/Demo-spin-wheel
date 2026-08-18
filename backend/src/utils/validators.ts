import crypto from 'crypto';

export function normalizePhone(phone: string): string {
  if (!phone) throw new Error('phone is required');
  let digits = String(phone).replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('01')) digits = '880' + digits.slice(1);
  if (digits.length === 10 && digits.startsWith('1')) digits = '880' + digits;
  if (!/^8801[0-9]{9}$/.test(digits)) throw new Error('invalid phone number');
  return digits;
}

export function isValidPhone(phone: string): boolean {
  try {
    normalizePhone(phone);
    return true;
  } catch {
    return false;
  }
}

export function genOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function genClaimToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function genCouponCode(): string {
  return 'WALT-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}
