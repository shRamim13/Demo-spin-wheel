import { Schema, model, Types } from 'mongoose';

export type CycleState = 'OPEN' | 'HOLDING' | 'LOCKED';

export interface PlayerDoc {
  _id: Types.ObjectId;
  phone?: string;
  email?: string;
  verifiedAt?: Date;
  marketingOptIn: boolean;
  optOutAt?: Date;
  externalUserId?: string;
  deviceHashes: string[];
  cycle: {
    state: CycleState;
    activeRewardId: Types.ObjectId | null;
    queuedRewardId: Types.ObjectId | null;
  };
  quota: {
    spinsUsed: number;
    resetAt: Date;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

const playerSchema = new Schema<PlayerDoc>({
  phone: { type: String, unique: true, sparse: true, trim: true },
  email: { type: String, sparse: true, trim: true },
  verifiedAt: { type: Date },
  marketingOptIn: { type: Boolean, default: false },
  optOutAt: { type: Date },
  externalUserId: { type: String, sparse: true },
  deviceHashes: { type: [String], default: [] },
  cycle: {
    state: { type: String, enum: ['OPEN', 'HOLDING', 'LOCKED'], default: 'OPEN' },
    activeRewardId: { type: Schema.Types.ObjectId, ref: 'Reward', default: null },
    queuedRewardId: { type: Schema.Types.ObjectId, ref: 'Reward', default: null }
  },
  quota: {
    spinsUsed: { type: Number, default: 0 },
    resetAt: { type: Date, default: Date.now }
  }
}, { timestamps: true });

export const Player = model<PlayerDoc>('Player', playerSchema);
