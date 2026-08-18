import { Schema, model, Types } from 'mongoose';

export interface SpinAttemptDoc {
  _id: Types.ObjectId;
  campaignId: Types.ObjectId;
  playerId: Types.ObjectId | null;
  deviceProfileId: Types.ObjectId;
  identityAtSpin: 'GUEST' | 'REGISTERED';
  prizeId: Types.ObjectId | null;
  result: 'WIN' | 'NO_PRIZE';
  rewardId: Types.ObjectId | null;
  createdAt?: Date;
  updatedAt?: Date;
}

const spinAttemptSchema = new Schema<SpinAttemptDoc>({
  campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
  playerId: { type: Schema.Types.ObjectId, ref: 'Player', default: null },
  deviceProfileId: { type: Schema.Types.ObjectId, ref: 'DeviceProfile', required: true },
  identityAtSpin: { type: String, enum: ['GUEST', 'REGISTERED'], required: true },
  prizeId: { type: Schema.Types.ObjectId, ref: 'Prize', default: null },
  result: { type: String, enum: ['WIN', 'NO_PRIZE'], required: true },
  rewardId: { type: Schema.Types.ObjectId, ref: 'Reward', default: null }
}, { timestamps: true });

spinAttemptSchema.index({ deviceProfileId: 1, createdAt: -1 });
spinAttemptSchema.index({ playerId: 1, createdAt: -1 });
spinAttemptSchema.index({ createdAt: 1 });

export const SpinAttempt = model<SpinAttemptDoc>('SpinAttempt', spinAttemptSchema);
