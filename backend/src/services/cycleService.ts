import { Campaign } from '../models/campaign';
import { Player } from '../models/player';
import { Reward } from '../models/reward';

export interface DeliverInput {
  orderId: string;
  mode: 'DELIVERED' | 'PICKED_UP';
}

export async function markOrderDelivered(input: DeliverInput): Promise<boolean> {
  if (!['DELIVERED', 'PICKED_UP'].includes(input.mode)) throw new Error('Invalid mode');
  const reward = await Reward.findOne({ orderId: input.orderId, status: 'REDEEMED' });
  if (!reward) throw new Error('No redeemed reward found for this order');
  if (input.mode === 'DELIVERED') reward.delivery.deliveredAt = new Date();
  else reward.delivery.pickedUpAt = new Date();
  await reward.save();

  const player = await Player.findById(reward.playerId);
  if (!player) throw new Error('Reward owner not found');

  player.cycle.state = 'OPEN';
  player.cycle.activeRewardId = null;

  if (player.cycle.queuedRewardId) {
    const queued = await Reward.findById(player.cycle.queuedRewardId);
    if (queued && queued.status === 'QUEUED') {
      const campaign = await Campaign.findById(queued.campaignId);
      queued.status = 'PROVISIONAL';
      queued.expiresAt = new Date(Date.now() + (campaign ? campaign.provisionalTtlHours : 24) * 3600 * 1000);
      await queued.save();
    }
    player.cycle.queuedRewardId = null;
  }
  await player.save();
  return true;
}

export async function sweepExpired(): Promise<number> {
  const now = new Date();
  const expired = await Reward.find({ status: 'CLAIMED', validityExpiresAt: { $lte: now } });
  for (const reward of expired) {
    reward.status = 'EXPIRED';
    await reward.save();
    const player = await Player.findById(reward.playerId);
    if (player && String(player.cycle.activeRewardId) === String(reward._id)) {
      player.cycle.state = 'OPEN';
      player.cycle.activeRewardId = null;
      await player.save();
    }
  }
  return expired.length;
}

export const cycleService = { markOrderDelivered, sweepExpired };
