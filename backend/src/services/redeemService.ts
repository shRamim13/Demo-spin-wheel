import { Player } from '../models/player';
import { Reward, RewardDoc } from '../models/reward';

export interface CartItem {
  categoryId: string;
  price: number;
  quantity: number;
}

function cartSubtotal(cartItems: CartItem[]): number {
  return cartItems.reduce((s, i) => s + i.price * i.quantity, 0);
}

async function getOwnedActiveReward(rewardId: string) {
  const reward = await Reward.findById(rewardId);
  if (!reward) throw new Error('Reward not found');
  if (reward.status !== 'CLAIMED') throw new Error(`Reward is not claimed (status: ${reward.status})`);
  if (reward.validityExpiresAt && new Date(reward.validityExpiresAt) < new Date()) {
    throw new Error('Reward validity expired');
  }
  const player = await Player.findById(reward.playerId);
  if (!player) throw new Error('Reward owner not found');
  if (String(player.cycle.activeRewardId) !== String(reward._id)) {
    throw new Error('Reward is not the player active reward');
  }
  return { reward, player };
}

export function computeDiscount(reward: RewardDoc, cartItems: CartItem[]) {
  const snapshot = reward.snapshot;
  const subtotal = cartSubtotal(cartItems);
  if (snapshot.minOrderValue > 0 && subtotal < snapshot.minOrderValue) {
    return { valid: false, reason: `Minimum order value ${snapshot.minOrderValue} not met`, subtotal };
  }

  const lines = cartItems.map((i) => ({
    categoryId: i.categoryId,
    price: i.price,
    quantity: i.quantity,
    lineTotal: i.price * i.quantity,
    discountApplied: 0
  }));

  switch (snapshot.type) {
    case 'POINTS': {
      const pointsToCredit = Math.min(snapshot.points, Math.floor(subtotal / 3));
      const discount = pointsToCredit * 3;
      return {
        valid: true,
        subtotal,
        discount,
        finalTotal: Math.max(0, subtotal - discount),
        pointsToCredit
      };
    }
    case 'FIXED_DISCOUNT': {
      const discount = Math.min(snapshot.value, subtotal);
      return { valid: true, subtotal, discount, finalTotal: subtotal - discount, pointsToCredit: 0 };
    }
    case 'PERCENT_DISCOUNT': {
      const allowed = snapshot.allowedCategories && snapshot.allowedCategories.length > 0
        ? snapshot.allowedCategories
        : [];
      const eligible = cartItems
        .filter((i) => allowed.length === 0 || allowed.includes(i.categoryId))
        .reduce((s, i) => s + i.price * i.quantity, 0);
      if (allowed.length > 0 && eligible <= 0) {
        return { valid: false, reason: 'Cart has no items from allowed categories', subtotal };
      }
      let discount = eligible * (snapshot.value / 100);
      if (snapshot.maxDiscountCap > 0) discount = Math.min(discount, snapshot.maxDiscountCap);
      discount = Math.min(discount, subtotal);
      return { valid: true, subtotal, discount, finalTotal: subtotal - discount, pointsToCredit: 0 };
    }
    case 'FREE_DELIVERY': {
      const discount = Math.min(snapshot.value, subtotal);
      return { valid: true, subtotal, discount, finalTotal: subtotal - discount, pointsToCredit: 0 };
    }
    case 'GIFT':
      return {
        valid: true,
        reason: 'Free gift line item added at redeem',
        subtotal,
        discount: 0,
        finalTotal: subtotal,
        pointsToCredit: 0
      };
    default:
      return { valid: false, reason: 'Unsupported reward type', subtotal };
  }
}

export interface ValidateInput {
  rewardId: string;
  cartItems: CartItem[];
}

export async function validateReward(input: ValidateInput) {
  const { reward } = await getOwnedActiveReward(input.rewardId);
  return computeDiscount(reward, input.cartItems || []);
}

export interface RedeemInput {
  rewardId: string;
  orderId: string;
  addressHash?: string;
  paymentMethod?: string;
}

export async function redeemReward(input: RedeemInput) {
  const { reward, player } = await getOwnedActiveReward(input.rewardId);
  reward.status = 'REDEEMED';
  reward.redeemedAt = new Date();
  reward.orderId = input.orderId;
  reward.redeemMeta.addressHash = input.addressHash || null;
  reward.redeemMeta.paymentMethod = input.paymentMethod || null;
  await reward.save();

  player.cycle.state = 'LOCKED';
  await player.save();

  return reward;
}

export const redeemService = { validateReward, redeemReward };
