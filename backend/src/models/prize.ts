import { Schema, model, Types } from 'mongoose';

export type PrizeTypeValue = 'POINTS' | 'FIXED_DISCOUNT' | 'PERCENT_DISCOUNT' | 'FREE_DELIVERY' | 'GIFT' | 'NO_PRIZE';

export interface PrizeDoc {
  _id: Types.ObjectId;
  campaignId: Types.ObjectId;
  name: string;
  type: PrizeTypeValue;
  value: number;
  maxDiscountCap: number;
  allowedCategories: string[];
  minOrderValue: number;
  odds: { guest: number; registered: number };
  stock: {
    total: number;
    remaining: number;
    dailyCap: number;
    usedToday: number;
    resetAt: Date;
  };
  validityDays: number;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const prizeSchema = new Schema<PrizeDoc>({
  campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: ['POINTS', 'FIXED_DISCOUNT', 'PERCENT_DISCOUNT', 'FREE_DELIVERY', 'GIFT', 'NO_PRIZE'], required: true },
  value: { type: Number, required: true },
  maxDiscountCap: { type: Number, default: 0 },
  allowedCategories: { type: [String], default: [] },
  minOrderValue: { type: Number, default: 0 },
  odds: {
    guest: { type: Number, default: 0 },
    registered: { type: Number, default: 0 }
  },
  stock: {
    total: { type: Number, default: 0 },
    remaining: { type: Number, default: 0 },
    dailyCap: { type: Number, default: 0 },
    usedToday: { type: Number, default: 0 },
    resetAt: { type: Date, default: Date.now }
  },
  validityDays: { type: Number, default: 7 },
  active: { type: Boolean, default: true, index: true }
}, { timestamps: true });

prizeSchema.index({ campaignId: 1, active: 1 });

export const Prize = model<PrizeDoc>('Prize', prizeSchema);
