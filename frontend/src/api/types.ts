export type PrizeType = 'POINTS' | 'FIXED_DISCOUNT' | 'PERCENT_DISCOUNT' | 'FREE_DELIVERY' | 'GIFT' | 'NO_PRIZE';
export type RewardStatus = 'PROVISIONAL' | 'QUEUED' | 'CLAIMED' | 'REDEEMED' | 'EXPIRED' | 'REVOKED';
export type CycleState = 'OPEN' | 'HOLDING' | 'LOCKED';

export interface Campaign {
  id: string;
  name: string;
  status: 'ACTIVE' | 'PAUSED' | 'ENDED';
  limits: { guestSpinsPerDay: number; userSpinsPerDay: number; deviceTotalSpinsPerDay: number; claimsPerDevicePerDay: number };
  provisionalTtlHours: number;
  budget: { dailyCapTaka: number; usedTakaToday: number; dailyPointsCap: number; usedPointsToday: number };
  killSwitch: boolean;
}

export interface Prize {
  id: string;
  campaignId: string;
  name: string;
  type: PrizeType;
  value: number;
  maxDiscountCap: number;
  allowedCategories: string[];
  minOrderValue: number;
  odds: { guest: number; registered: number };
  stock: { total: number; remaining: number; dailyCap: number; usedToday: number };
  validityDays: number;
  active: boolean;
}

export interface Reward {
  id: string;
  campaignId: string;
  prizeId: string;
  playerId?: string;
  status: RewardStatus;
  swapOffer?: boolean;
  claimToken?: string;
  snapshot: {
    type: PrizeType;
    value: number;
    points: number;
    code?: string;
    maxDiscountCap: number;
    allowedCategories: string[];
    validityDays: number;
  };
  expiresAt?: string;
  claimedAt?: string;
  validityExpiresAt?: string;
  redeemedAt?: string;
  orderId?: string;
  delivery: { deliveredAt?: string; pickedUpAt?: string };
  redeemMeta?: { addressHash?: string; paymentRef?: string; paymentMethod?: string };
}

export interface SpinResult {
  success: boolean;
  message: string;
  identityAtSpin: 'GUEST' | 'REGISTERED';
  reward?: Reward;
  prizeName?: string;
  spinsRemainingToday: number;
}

export interface ClaimResult {
  success: boolean;
  message: string;
  reward: Reward;
  player: { id: string; phone: string; cycle: { state: CycleState }; quota: { spinsUsed: number } };
}

export interface OtpResult {
  success: boolean;
  devOtp?: string;
}

export interface AuthResult {
  success: boolean;
  message: string;
  isNew: boolean;
  player: { id: string; phone: string; cycle: { state: CycleState }; quota: { spinsUsed: number } };
}

export interface ValidateResult {
  valid: boolean;
  reason?: string;
  subtotal: number;
  discount: number;
  finalTotal: number;
  pointsToCredit: number;
  lines: { categoryId: string; price: number; quantity: number; lineTotal: number; discountApplied: number }[];
}

export interface Stats {
  campaignId: string;
  spinsToday: number;
  winsToday: number;
  claimsToday: number;
  redemptionsToday: number;
  budgetUsedTakaToday: number;
  budgetCapTaka: number;
  pointsUsedToday: number;
  pointsCap: number;
  provisionalPending: number;
  queuedPending: number;
  totalPlayers: number;
  killSwitch: boolean;
  campaignStatus: string;
  perPrize: { prizeId: string; name: string; spinsWon: number; claimed: number; redeemed: number }[];
}