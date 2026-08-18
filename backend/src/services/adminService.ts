import { Campaign } from '../models/campaign';
import { Prize, PrizeTypeValue } from '../models/prize';
import { Player } from '../models/player';
import { SpinAttempt } from '../models/spinAttempt';
import { Reward } from '../models/reward';
import { AuditLog } from '../models/auditLog';
import { Types } from 'mongoose';

async function logAudit(
  adminId: Types.ObjectId,
  action: string,
  entity: string,
  entityId: Types.ObjectId | null,
  before: unknown,
  after: unknown
) {
  return AuditLog.create({ adminId, action, entity, entityId, before, after });
}

export async function adminStats(adminId: Types.ObjectId) {
  const campaign = await Campaign.findOne({ status: 'ACTIVE' }).sort({ createdAt: -1 });
  if (!campaign) throw new Error('No active campaign');
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const [spins, wins, claims, redemptions, provisional, queued, players] = await Promise.all([
    SpinAttempt.countDocuments({ campaignId: campaign._id, createdAt: { $gte: start } }),
    SpinAttempt.countDocuments({ campaignId: campaign._id, createdAt: { $gte: start }, result: 'WIN' }),
    Reward.countDocuments({ campaignId: campaign._id, claimedAt: { $gte: start } }),
    Reward.countDocuments({ campaignId: campaign._id, redeemedAt: { $gte: start } }),
    Reward.countDocuments({ campaignId: campaign._id, status: 'PROVISIONAL' }),
    Reward.countDocuments({ campaignId: campaign._id, status: 'QUEUED' }),
    Player.countDocuments()
  ]);

  const perPrize = await SpinAttempt.aggregate([
    { $match: { campaignId: campaign._id, createdAt: { $gte: start }, result: 'WIN' } },
    { $group: { _id: '$prizeId', spinsWon: { $sum: 1 } } },
    { $lookup: { from: 'prizes', localField: '_id', foreignField: '_id', as: 'prize' } },
    { $unwind: '$prize' },
    { $project: { prizeId: '$_id', name: '$prize.name', spinsWon: 1 } }
  ]);

  const claimedAgg = await Reward.aggregate([
    { $match: { campaignId: campaign._id, claimedAt: { $gte: start } } },
    { $group: { _id: '$prizeId', claimed: { $sum: 1 } } }
  ]);
  const redeemedAgg = await Reward.aggregate([
    { $match: { campaignId: campaign._id, redeemedAt: { $gte: start } } },
    { $group: { _id: '$prizeId', redeemed: { $sum: 1 } } }
  ]);
  const claimedMap = Object.fromEntries(claimedAgg.map((r) => [String(r._id), r.claimed]));
  const redeemedMap = Object.fromEntries(redeemedAgg.map((r) => [String(r._id), r.redeemed]));

  await logAudit(adminId, 'stats', 'Campaign', campaign._id, null, null);
  return {
    campaignId: campaign._id,
    spinsToday: spins,
    winsToday: wins,
    claimsToday: claims,
    redemptionsToday: redemptions,
    budgetUsedTakaToday: campaign.budget.usedTakaToday,
    budgetCapTaka: campaign.budget.dailyCapTaka,
    pointsUsedToday: campaign.budget.usedPointsToday,
    pointsCap: campaign.budget.dailyPointsCap,
    provisionalPending: provisional,
    queuedPending: queued,
    totalPlayers: players,
    killSwitch: campaign.killSwitch,
    campaignStatus: campaign.status,
    perPrize: perPrize.map((r) => ({
      prizeId: r.prizeId,
      name: r.name,
      spinsWon: r.spinsWon,
      claimed: claimedMap[String(r._id)] || 0,
      redeemed: redeemedMap[String(r._id)] || 0,
      budgetSpentTaka: 0
    }))
  };
}

export async function adminPrizes(input: { campaignId: string }, adminId: Types.ObjectId) {
  await logAudit(adminId, 'list', 'Prize', null, null, null);
  return Prize.find({ campaignId: input.campaignId });
}

export interface PrizeInput {
  id?: string;
  campaignId: string;
  name: string;
  type: string;
  value: number;
  maxDiscountCap?: number;
  allowedCategories?: string[];
  minOrderValue?: number;
  odds: { guest: number; registered: number };
  stock: { total: number; dailyCap: number };
  validityDays?: number;
  active?: boolean;
}

export async function adminUpsertPrize(input: { input: PrizeInput }, adminId: Types.ObjectId) {
  await logAudit(adminId, 'upsert', 'Prize', null, null, input.input);
  if (input.input.id) {
    const prize = await Prize.findById(input.input.id);
    if (!prize) throw new Error('Prize not found');
    prize.name = input.input.name;
    prize.type = input.input.type as PrizeTypeValue;
    prize.value = input.input.value;
    prize.maxDiscountCap = input.input.maxDiscountCap ?? prize.maxDiscountCap;
    prize.allowedCategories = input.input.allowedCategories ?? prize.allowedCategories;
    prize.minOrderValue = input.input.minOrderValue ?? prize.minOrderValue;
    prize.odds.guest = input.input.odds.guest;
    prize.odds.registered = input.input.odds.registered;
    prize.validityDays = input.input.validityDays ?? prize.validityDays;
    prize.active = input.input.active ?? prize.active;
    if (input.input.stock) {
      if (input.input.stock.total > prize.stock.total) {
        prize.stock.remaining += input.input.stock.total - prize.stock.total;
      } else if (input.input.stock.total < prize.stock.remaining) {
        prize.stock.remaining = input.input.stock.total;
      }
      prize.stock.total = input.input.stock.total;
      prize.stock.dailyCap = input.input.stock.dailyCap ?? prize.stock.dailyCap;
    }
    await prize.save();
    return prize;
  }
  return Prize.create({
    campaignId: input.input.campaignId,
    name: input.input.name,
    type: input.input.type as PrizeTypeValue,
    value: input.input.value,
    maxDiscountCap: input.input.maxDiscountCap || 0,
    allowedCategories: input.input.allowedCategories || [],
    minOrderValue: input.input.minOrderValue || 0,
    odds: { guest: input.input.odds.guest, registered: input.input.odds.registered },
    stock: {
      total: input.input.stock.total,
      remaining: input.input.stock.total,
      dailyCap: input.input.stock.dailyCap || 0,
      usedToday: 0
    },
    validityDays: input.input.validityDays || 7,
    active: input.input.active ?? true
  });
}

export interface CampaignInput {
  id?: string;
  name?: string;
  status?: string;
  startDate?: Date;
  endDate?: Date;
  limits?: {
    guestSpinsPerDay?: number;
    userSpinsPerDay?: number;
    deviceTotalSpinsPerDay?: number;
    claimsPerDevicePerDay?: number;
  };
  provisionalTtlHours?: number;
  budget?: { dailyCapTaka?: number; dailyPointsCap?: number };
  killSwitch?: boolean;
}

export async function adminSetCampaign(input: { input: CampaignInput }, adminId: Types.ObjectId) {
  await logAudit(adminId, 'set', 'Campaign', null, null, input.input);
  if (input.input.id) {
    const camp = await Campaign.findById(input.input.id);
    if (!camp) throw new Error('Campaign not found');
    if (input.input.name) camp.name = input.input.name;
    if (input.input.status) camp.status = input.input.status as 'ACTIVE' | 'PAUSED' | 'ENDED';
    if (input.input.startDate) camp.startDate = input.input.startDate;
    if (input.input.endDate) camp.endDate = input.input.endDate;
    if (input.input.provisionalTtlHours) camp.provisionalTtlHours = input.input.provisionalTtlHours;
    if (input.input.limits) {
      camp.limits.guestSpinsPerDay = input.input.limits.guestSpinsPerDay ?? camp.limits.guestSpinsPerDay;
      camp.limits.userSpinsPerDay = input.input.limits.userSpinsPerDay ?? camp.limits.userSpinsPerDay;
      camp.limits.deviceTotalSpinsPerDay = input.input.limits.deviceTotalSpinsPerDay ?? camp.limits.deviceTotalSpinsPerDay;
      camp.limits.claimsPerDevicePerDay = input.input.limits.claimsPerDevicePerDay ?? camp.limits.claimsPerDevicePerDay;
    }
    if (input.input.budget) {
      camp.budget.dailyCapTaka = input.input.budget.dailyCapTaka ?? camp.budget.dailyCapTaka;
      camp.budget.dailyPointsCap = input.input.budget.dailyPointsCap ?? camp.budget.dailyPointsCap;
    }
    if (typeof input.input.killSwitch === 'boolean') camp.killSwitch = input.input.killSwitch;
    await camp.save();
    return camp;
  }
  return Campaign.create({
    name: input.input.name || 'Spin & Win Campaign',
    status: (input.input.status as 'ACTIVE' | 'PAUSED' | 'ENDED') || 'ACTIVE',
    startDate: input.input.startDate,
    endDate: input.input.endDate,
    limits: {
      guestSpinsPerDay: input.input.limits?.guestSpinsPerDay ?? 10,
      userSpinsPerDay: input.input.limits?.userSpinsPerDay ?? 5,
      deviceTotalSpinsPerDay: input.input.limits?.deviceTotalSpinsPerDay ?? 40,
      claimsPerDevicePerDay: input.input.limits?.claimsPerDevicePerDay ?? 5
    },
    provisionalTtlHours: input.input.provisionalTtlHours ?? 24,
    budget: {
      dailyCapTaka: input.input.budget?.dailyCapTaka ?? 0,
      usedTakaToday: 0,
      dailyPointsCap: input.input.budget?.dailyPointsCap ?? 0,
      usedPointsToday: 0
    },
    killSwitch: input.input.killSwitch ?? false
  });
}

export async function adminPause(input: { kill: boolean }, adminId: Types.ObjectId) {
  const camp = await Campaign.findOne({ status: 'ACTIVE' }).sort({ createdAt: -1 });
  if (!camp) throw new Error('No active campaign');
  await logAudit(adminId, 'killSwitch', 'Campaign', camp._id, { killSwitch: camp.killSwitch }, { killSwitch: input.kill });
  camp.killSwitch = input.kill;
  await camp.save();
  return camp;
}

export async function csManualUnlock(input: { playerId: string; reason: string }, adminId: Types.ObjectId) {
  const player = await Player.findById(input.playerId);
  if (!player) throw new Error('Player not found');
  await logAudit(adminId, 'manualUnlock', 'Player', player._id, { ...player.cycle }, { reason: input.reason });
  if (player.cycle.activeRewardId) {
    await Reward.updateOne(
      { _id: player.cycle.activeRewardId, status: 'CLAIMED' },
      { status: 'REVOKED' }
    );
  }
  player.cycle.state = 'OPEN';
  player.cycle.activeRewardId = null;
  player.cycle.queuedRewardId = null;
  await player.save();
  return true;
}

export async function adminRewards(campaignId: string, status?: string) {
  const filter: Record<string, unknown> = { campaignId };
  if (status === 'REDEEMED') {
    filter.status = 'REDEEMED';
    filter['delivery.deliveredAt'] = null;
    filter['delivery.pickedUpAt'] = null;
  } else if (status) {
    filter.status = status;
  }
  const docs = await Reward.find(filter)
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();
  return docs.map((r) => ({ ...r, id: String(r._id) }));
}

export const adminService = {
  adminStats,
  adminPrizes,
  adminUpsertPrize,
  adminSetCampaign,
  adminPause,
  csManualUnlock,
  adminRewards
};
