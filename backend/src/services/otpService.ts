import { genOtp, normalizePhone } from '../utils/validators';

const codes = new Map<string, { otp: string; expiresAt: number }>();
const lastSent = new Map<string, number>();

export const IS_PROD = process.env.NODE_ENV === 'production';

export function sendOtp(phone: string): { success: boolean; devOtp: string | null } {
  const p = normalizePhone(phone);
  const now = Date.now();
  if (IS_PROD) {
    const prev = lastSent.get(p);
    if (prev && now - prev < 60000) throw new Error('OTP already sent — wait 60s');
  }
  const otp = process.env.DEMO_OTP || genOtp();
  codes.set(p, { otp, expiresAt: now + 10 * 60 * 1000 });
  lastSent.set(p, now);
  console.log(`[OTP] ${p} -> ${otp}`);
  return { success: true, devOtp: IS_PROD ? null : otp };
}

export function verifyOtp(phone: string, otp: string): boolean {
  const p = normalizePhone(phone);
  const entry = codes.get(p);
  if (!entry) throw new Error('OTP not requested or expired');
  if (Date.now() > entry.expiresAt) {
    codes.delete(p);
    throw new Error('OTP expired');
  }
  if (String(entry.otp) !== String(otp)) throw new Error('Invalid OTP');
  codes.delete(p);
  return true;
}

export const otpService = { sendOtp, verifyOtp };