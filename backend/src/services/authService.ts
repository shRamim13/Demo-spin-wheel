import { Player } from '../models/player';
import { otpService } from './otpService';
import { normalizePhone } from '../utils/validators';

export interface PhoneLoginInput {
  phone: string;
  otp: string;
}

export async function phoneLogin(input: PhoneLoginInput) {
  const p = normalizePhone(input.phone);
  otpService.verifyOtp(p, input.otp);

  let player = await Player.findOne({ phone: p });
  const isNew = !player;
  if (!player) {
    player = await Player.create({ phone: p, verifiedAt: new Date() });
  }
  return {
    success: true,
    message: isNew ? 'Account created & signed in' : 'Signed in',
    isNew,
    player
  };
}

export const authService = { phoneLogin };