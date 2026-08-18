import { Campaign } from '../models/campaign';
import { Prize, PrizeDoc } from '../models/prize';
import { Player } from '../models/player';
import { DeviceProfile } from '../models/deviceProfile';
import { Reward } from '../models/reward';
import { AuditLog } from '../models/auditLog';
import { otpService } from './otpService';
import { normalizePhone, genCouponCode } from '../utils/validators';

const COUPON_TYPES = ['FIXED_DISCOUNT', 'PERCENT_DISCOUNT', 'FREE_DELIVERY'];

function budgetProxyValue(prize: PrizeDoc): number {
  return prize.type === 'PERCENT_DISCOUNT' ? (prize.maxDiscountCap || 0) : prize.value;
}

export interface ClaimInput {
  claimToken: string;
  phone?: string;
  otp?: string;
  playerId?: string;
  optIn?: boolean;
}

export async function claimReward(input: ClaimInput) {
  let player = input.playerId ? await Player.findById(input.playerId) : null;
  let isNewPlayer = false;
  let phone: string | null = null;
  if (input.playerId) {
    if (!player) throw new Error('Player not found');
  } else {
    if (!input.phone || !input.otp) throw new Error('Phone and OTP are required to claim');
    phone = normalizePhone(input.phone);
    otpService.verifyOtp(phone, input.otp);
    player = await Player.findOne({ phone });
    isNewPlayer = !player;
    if (!player) {
      player = await Player.create({ phone, verifiedAt: new Date(), marketingOptIn: !!input.optIn });
    }
  }
  if (!player) throw new Error('Player not found');

  const reward = await Reward.findOne({ claimToken: input.claimToken });
  if (!reward) throw new Error('Unknown claim token');
  if (reward.status !== 'PROVISIONAL') {
    if (reward.status === 'QUEUED') throw new Error('Reward is queued — claim after your cycle unlocks');
    if (reward.status === 'CLAIMED') throw new Error('Reward already claimed');
    throw new Error(`Reward cannot be claimed (status: ${reward.status})`);
  }

  const device = await DeviceProfile.findById(reward.deviceProfileId);
  if (input.playerId) {
    const owned = reward.playerId
      ? reward.playerId.equals(player._id)
      : !!device && player.deviceHashes.includes(device.deviceHash);
    if (!owned) throw new Error('This reward belongs to another account');
  }

  const prize = await Prize.findById(reward.prizeId);
  if (!prize) throw new Error('Prize no longer available');
  if (!prize.active) throw new Error('Prize no longer active');

  const swap = reward.swapOffer && player.cycle.state === 'HOLDING';
  if (player.cycle.state !== 'OPEN' && !swap) {
    if (player.cycle.state === 'HOLDING') throw new Error('You already have an active reward');
    if (player.cycle.state === 'LOCKED') throw new Error('Your cycle is locked until delivery completes');
    throw new Error('Player cycle not in OPEN state');
  }

  const campaign = await Campaign.findById(reward.campaignId);
  if (!campaign || campaign.killSwitch) throw new Error('Campaign is unavailable');

  const stockFilter: Record<string, unknown> = { _id: prize._id, 'stock.remaining': { $gt: 0 } };
  if (prize.stock.dailyCap > 0) {
    stockFilter.$expr = { $lt: ['$stock.usedToday', '$stock.dailyCap'] };
  }
  const claimedPrize = await Prize.findOneAndUpdate(
    stockFilter,
    { $inc: { 'stock.remaining': -1, 'stock.usedToday': 1 } },
    { new: true }
  );
  if (!claimedPrize) throw new Error('Prize out of stock or daily stock cap reached');

  if (reward.snapshot.type === 'POINTS') {
    const points = reward.snapshot.points;
    const cap = campaign.budget.dailyPointsCap;
    if (cap > 0) {
      const upd = await Campaign.findOneAndUpdate(
        {
          _id: campaign._id,
          $expr: { $lte: [{ $add: ['$budget.usedPointsToday', points] }, '$budget.dailyPointsCap'] }
        },
        { $inc: { 'budget.usedPointsToday': points } },
        { new: true }
      );
      if (!upd) {
        await Prize.updateOne({ _id: prize._id }, { $inc: { 'stock.remaining': 1, 'stock.usedToday': -1 } });
        throw new Error('Daily points budget exhausted');
      }
    }
  } else {
    const cost = budgetProxyValue(prize);
    const capTaka = campaign.budget.dailyCapTaka;
    if (capTaka > 0 && cost > 0) {
      const upd = await Campaign.findOneAndUpdate(
        {
          _id: campaign._id,
          $expr: { $lte: [{ $add: ['$budget.usedTakaToday', cost] }, '$budget.dailyCapTaka'] }
        },
        { $inc: { 'budget.usedTakaToday': cost } },
        { new: true }
      );
      if (!upd) {
        await Prize.updateOne({ _id: prize._id }, { $inc: { 'stock.remaining': 1, 'stock.usedToday': -1 } });
        await Campaign.updateOne({ _id: campaign._id }, { status: 'PAUSED' });
        throw new Error('Daily budget exhausted — campaign auto-paused');
      }
    }
  }

  if (COUPON_TYPES.includes(reward.snapshot.type)) {
    reward.snapshot.code = genCouponCode();
  }

  if (swap) {
    const prevId = player.cycle.activeRewardId;
    if (prevId) {
      await Reward.updateOne({ _id: prevId }, { $set: { status: 'REVOKED' } });
    }
  }

  reward.status = 'CLAIMED';
  reward.claimedAt = new Date();
  reward.playerId = player._id;
  reward.expiresAt = null;
  reward.validityExpiresAt = new Date(Date.now() + reward.snapshot.validityDays * 24 * 3600 * 1000);
  await reward.save();

  player.cycle.state = 'HOLDING';
  player.cycle.activeRewardId = reward._id;
  if (isNewPlayer) {
    const device = await DeviceProfile.findById(reward.deviceProfileId);
    if (device) {
      if (!player.deviceHashes.includes(device.deviceHash)) player.deviceHashes.push(device.deviceHash);
      if (phone && !device.linkedPhones.includes(phone)) device.linkedPhones.push(phone);
      device.counters.claimsToday += 1;
      if (device.counters.claimsToday > campaign.limits.claimsPerDevicePerDay) {
        if (!device.riskFlags.includes('claims_soft_cap_exceeded')) {
          device.riskFlags.push('claims_soft_cap_exceeded');
        }
      }
      await device.save();
    }
  }
  await player.save();

  return { success: true, message: swap ? 'Reward swapped — your previous reward was replaced' : 'Reward claimed', reward, player, isNewPlayer };
}

export async function declineSwap(input: { claimToken: string; playerId: string }) {
  const reward = await Reward.findOne({ claimToken: input.claimToken });
  if (!reward) throw new Error('Unknown claim token');
  if (reward.status !== 'PROVISIONAL') throw new Error('Nothing to decline');
  if (!reward.swapOffer) throw new Error('Not a swap offer');
  if (!reward.playerId || !reward.playerId.equals(input.playerId)) throw new Error('Not your reward');
  reward.status = 'REVOKED';
  await reward.save();
  return reward;
}

export const claimService = { claimReward, declineSwap };
