import { Schema, model, Types } from 'mongoose';
import { PrizeTypeValue } from './prize';

export type RewardStatus = 'PROVISIONAL' | 'QUEUED' | 'CLAIMED' | 'REDEEMED' | 'EXPIRED' | 'REVOKED';

export interface RewardDoc {
  _id: Types.ObjectId;
  campaignId: Types.ObjectId;
  prizeId: Types.ObjectId;
  playerId: Types.ObjectId | null;
  deviceProfileId: Types.ObjectId;
  claimToken: string;
  status: RewardStatus;
  swapOffer: boolean;
  snapshot: {
    type: PrizeTypeValue;
    value: number;
    points: number;
    code: string | null;
    maxDiscountCap: number;
    allowedCategories: string[];
    minOrderValue: number;
    validityDays: number;
  };
  expiresAt: Date | null;
  claimedAt: Date | null;
  validityExpiresAt: Date | null;
  redeemedAt: Date | null;
  orderId: string | null;
  delivery: {
    deliveredAt: Date | null;
    pickedUpAt: Date | null;
    returnedAt: Date | null;
    refundedAt: Date | null;
  };
  redeemMeta: {
    addressHash: string | null;
    paymentRef: string | null;
    paymentMethod: string | null;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

const rewardSchema = new Schema<RewardDoc>({
  campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
  prizeId: { type: Schema.Types.ObjectId, ref: 'Prize', required: true },
  playerId: { type: Schema.Types.ObjectId, ref: 'Player', default: null },
  deviceProfileId: { type: Schema.Types.ObjectId, ref: 'DeviceProfile', required: true },
  claimToken: { type: String, required: true, unique: true },
  status: { type: String, enum: ['PROVISIONAL', 'QUEUED', 'CLAIMED', 'REDEEMED', 'EXPIRED', 'REVOKED'], default: 'PROVISIONAL', index: true },
  swapOffer: { type: Boolean, default: false },
  snapshot: {
    type: { type: String, enum: ['POINTS', 'FIXED_DISCOUNT', 'PERCENT_DISCOUNT', 'FREE_DELIVERY', 'GIFT', 'NO_PRIZE'], required: true },
    value: { type: Number, required: true },
    points: { type: Number, default: 0 },
    code: { type: String, default: null },
    maxDiscountCap: { type: Number, default: 0 },
    allowedCategories: { type: [String], default: [] },
    minOrderValue: { type: Number, default: 0 },
    validityDays: { type: Number, default: 7 }
  },
  expiresAt: { type: Date, default: null },
  claimedAt: { type: Date, default: null },
  validityExpiresAt: { type: Date, default: null },
  redeemedAt: { type: Date, default: null },
  orderId: { type: String, default: null },
  delivery: {
    deliveredAt: { type: Date, default: null },
    pickedUpAt: { type: Date, default: null },
    returnedAt: { type: Date, default: null },
    refundedAt: { type: Date, default: null }
  },
  redeemMeta: {
    addressHash: { type: String, default: null },
    paymentRef: { type: String, default: null },
    paymentMethod: { type: String, default: null }
  }
}, { timestamps: true });

rewardSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { status: 'PROVISIONAL' } });
rewardSchema.index({ deviceProfileId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'PROVISIONAL' } });
rewardSchema.index({ playerId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'CLAIMED' } });
rewardSchema.index({ 'snapshot.code': 1 }, { unique: true, partialFilterExpression: { 'snapshot.code': { $type: 'string' } } });
rewardSchema.index({ orderId: 1 }, { sparse: true });

export const Reward = model<RewardDoc>('Reward', rewardSchema);
