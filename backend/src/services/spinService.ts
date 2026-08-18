import { Campaign } from '../models/campaign';
import { Prize } from '../models/prize';
import { Player, PlayerDoc } from '../models/player';
import { DeviceProfile } from '../models/deviceProfile';
import { SpinAttempt } from '../models/spinAttempt';
import { Reward, RewardDoc } from '../models/reward';
import type { HydratedDocument } from 'mongoose';
import { pickWinner } from '../utils/weightedRandom';
import { genClaimToken } from '../utils/validators';
import { hashDevice, normalizeIp } from '../utils/device';

const idempotency = new Map<string, { at: number; attemptId: unknown }>();
const IDEM_WINDOW_MS = Number(process.env.IDEM_WINDOW_MS || 20000);

function isStale(resetAt?: Date | null): boolean {
  const now = new Date();
  const d = resetAt ? new Date(resetAt) : new Date(0);
  return (
    d.getUTCFullYear() !== now.getUTCFullYear() ||
    d.getUTCMonth() !== now.getUTCMonth() ||
    d.getUTCDate() !== now.getUTCDate()
  );
}

export interface SpinInput {
  deviceHash: string;
  fingerprint?: string;
  playerId?: string;
}

export interface SpinContext {
  ip?: string;
}

export async function spinWheel(input: SpinInput, ctx: SpinContext = {}) {
  const { deviceHash, fingerprint, playerId } = input;
  const campaign = await Campaign.findOne({ status: 'ACTIVE' }).sort({ createdAt: -1 });
  if (!campaign) throw new Error('No active campaign found');
  if (campaign.killSwitch) throw new Error('Wheel is currently stopped');

  const devHash = hashDevice(deviceHash, fingerprint);
  let device = await DeviceProfile.findOne({ deviceHash: devHash });
  if (!device) {
    device = await DeviceProfile.create({ deviceHash: devHash, ips: [normalizeIp(ctx.ip)] });
  } else {
    if (!device.ips.includes(normalizeIp(ctx.ip))) device.ips.push(normalizeIp(ctx.ip));
    device.lastSeenAt = new Date();
    if (isStale(device.counters.resetAt)) {
      device.counters.guestSpinsToday = 0;
      device.counters.totalSpinsToday = 0;
      device.counters.claimsToday = 0;
      device.counters.resetAt = new Date();
    }
  }

  let identity: 'GUEST' | 'REGISTERED' = 'GUEST';
  let player: HydratedDocument<PlayerDoc> | null = null;
  if (playerId) {
    player = await Player.findById(playerId);
    if (!player) throw new Error('Invalid player');
    identity = 'REGISTERED';
    if (player.cycle.state === 'LOCKED') throw new Error('Your cycle is locked until delivery completes');
    if (isStale(player.quota.resetAt)) {
      player.quota.spinsUsed = 0;
      player.quota.resetAt = new Date();
    }
  }

  const idemKey = devHash + '|' + (fingerprint || 'none');
  const prev = idempotency.get(idemKey);
  if (IDEM_WINDOW_MS > 0 && prev && Date.now() - prev.at < IDEM_WINDOW_MS) {
    const attempt = await SpinAttempt.findById(prev.attemptId);
    if (attempt) {
      const reward = attempt.rewardId ? await Reward.findById(attempt.rewardId) : null;
      const remaining =
        identity === 'GUEST'
          ? Math.max(0, campaign.limits.guestSpinsPerDay - device.counters.guestSpinsToday - 1)
          : Math.max(0, campaign.limits.userSpinsPerDay - player!.quota.spinsUsed - 1);
      return {
        success: true,
        message: 'Duplicate spin ignored (idempotency)',
        spinAttemptId: attempt._id,
        identityAtSpin: attempt.identityAtSpin,
        reward: reward && attempt.result === 'WIN' ? reward : null,
        prizeName: reward ? reward.snapshot.type : null,
        spinsRemainingToday: remaining
      };
    }
  }

  const { guestSpinsPerDay, userSpinsPerDay, deviceTotalSpinsPerDay } = campaign.limits;
  if (device.counters.totalSpinsToday >= deviceTotalSpinsPerDay) {
    throw new Error('Device daily spin limit reached');
  }
  if (identity === 'GUEST') {
    if (device.counters.guestSpinsToday >= guestSpinsPerDay) {
      throw new Error('Guest daily spin limit reached');
    }
  } else if (player!.quota.spinsUsed >= userSpinsPerDay) {
    throw new Error('Registered daily spin limit reached');
  }

  const prizes = await Prize.find({ campaignId: campaign._id, active: true });
  let { prize } = pickWinner(prizes, identity);

  let reward: HydratedDocument<RewardDoc> | null = null;
  let message = 'No prize this spin';
  if (prize) {
    const hasPending = await Reward.exists({ deviceProfileId: device._id, status: 'PROVISIONAL' });
    if (hasPending && !(identity === 'REGISTERED' && player!.cycle.state === 'HOLDING')) {
      message = 'Claim your pending reward first — win forfeited';
      prize = null;
    }
  }
  if (prize) {
    let status: 'PROVISIONAL' | 'QUEUED' = 'PROVISIONAL';
    let expiresAt: Date | null = new Date(Date.now() + campaign.provisionalTtlHours * 3600 * 1000);
    if (identity === 'REGISTERED' && player!.cycle.state === 'HOLDING') {
      if (player!.cycle.queuedRewardId) {
        message = 'You already have a queued reward — win forfeited';
      } else {
        status = 'QUEUED';
        expiresAt = null;
      }
    }
    if (!(identity === 'REGISTERED' && player!.cycle.state === 'HOLDING' && player!.cycle.queuedRewardId)) {
      reward = await Reward.create({
        campaignId: campaign._id,
        prizeId: prize._id,
        playerId: identity === 'REGISTERED' ? player!._id : null,
        deviceProfileId: device._id,
        claimToken: genClaimToken(),
        status,
        snapshot: {
          type: prize.type,
          value: prize.value,
          points: prize.type === 'POINTS' ? prize.value : 0,
          code: null,
          maxDiscountCap: prize.maxDiscountCap || 0,
          allowedCategories: prize.allowedCategories || [],
          minOrderValue: prize.minOrderValue || 0,
          validityDays: prize.validityDays
        },
        expiresAt
      });
      if (status === 'QUEUED') {
        player!.cycle.queuedRewardId = reward._id;
        await player!.save();
      }
      message = prize.name;
    }
  }

  if (identity === 'GUEST') device.counters.guestSpinsToday += 1;
  device.counters.totalSpinsToday += 1;
  await device.save();

  if (identity === 'REGISTERED') {
    player!.quota.spinsUsed += 1;
    await player!.save();
  }

  const attempt = await SpinAttempt.create({
    campaignId: campaign._id,
    playerId: identity === 'REGISTERED' ? player!._id : null,
    deviceProfileId: device._id,
    identityAtSpin: identity,
    prizeId: prize ? prize._id : null,
    result: reward ? 'WIN' : 'NO_PRIZE',
    rewardId: reward ? reward._id : null
  });
  idempotency.set(idemKey, { at: Date.now(), attemptId: attempt._id });

  const remaining =
    identity === 'GUEST'
      ? Math.max(0, guestSpinsPerDay - device.counters.guestSpinsToday)
      : Math.max(0, userSpinsPerDay - player!.quota.spinsUsed);

  return {
    success: true,
    message,
    spinAttemptId: attempt._id,
    identityAtSpin: identity,
    reward,
    prizeName: reward ? prize!.name : null,
    spinsRemainingToday: remaining
  };
}

export const spinService = { spinWheel };
