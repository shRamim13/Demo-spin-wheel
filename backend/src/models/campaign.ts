import { Schema, model, Types } from 'mongoose';

export interface CampaignDoc {
  _id: Types.ObjectId;
  name: string;
  status: 'ACTIVE' | 'PAUSED' | 'ENDED';
  startDate?: Date;
  endDate?: Date;
  limits: {
    guestSpinsPerDay: number;
    userSpinsPerDay: number;
    deviceTotalSpinsPerDay: number;
    claimsPerDevicePerDay: number;
  };
  provisionalTtlHours: number;
  budget: {
    dailyCapTaka: number;
    usedTakaToday: number;
    dailyPointsCap: number;
    usedPointsToday: number;
    resetAt: Date;
  };
  killSwitch: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const campaignSchema = new Schema<CampaignDoc>({
  name: { type: String, required: true, trim: true },
  status: { type: String, enum: ['ACTIVE', 'PAUSED', 'ENDED'], default: 'ACTIVE', index: true },
  startDate: { type: Date, default: Date.now },
  endDate: { type: Date },
  limits: {
    guestSpinsPerDay: { type: Number, default: 10 },
    userSpinsPerDay: { type: Number, default: 5 },
    deviceTotalSpinsPerDay: { type: Number, default: 40 },
    claimsPerDevicePerDay: { type: Number, default: 5 }
  },
  provisionalTtlHours: { type: Number, default: 24 },
  budget: {
    dailyCapTaka: { type: Number, default: 0 },
    usedTakaToday: { type: Number, default: 0 },
    dailyPointsCap: { type: Number, default: 0 },
    usedPointsToday: { type: Number, default: 0 },
    resetAt: { type: Date, default: Date.now }
  },
  killSwitch: { type: Boolean, default: false }
}, { timestamps: true });

export const Campaign = model<CampaignDoc>('Campaign', campaignSchema);
