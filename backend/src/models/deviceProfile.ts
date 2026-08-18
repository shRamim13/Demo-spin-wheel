import { Schema, model, Types } from 'mongoose';

export interface DeviceProfileDoc {
  _id: Types.ObjectId;
  deviceHash: string;
  ips: string[];
  linkedPhones: string[];
  counters: {
    guestSpinsToday: number;
    totalSpinsToday: number;
    claimsToday: number;
    resetAt: Date;
  };
  riskFlags: string[];
  lastSeenAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const deviceProfileSchema = new Schema<DeviceProfileDoc>({
  deviceHash: { type: String, required: true, unique: true },
  ips: { type: [String], default: [] },
  linkedPhones: { type: [String], default: [] },
  counters: {
    guestSpinsToday: { type: Number, default: 0 },
    totalSpinsToday: { type: Number, default: 0 },
    claimsToday: { type: Number, default: 0 },
    resetAt: { type: Date, default: Date.now }
  },
  riskFlags: { type: [String], default: [] },
  lastSeenAt: { type: Date, default: Date.now }
}, { timestamps: true });

export const DeviceProfile = model<DeviceProfileDoc>('DeviceProfile', deviceProfileSchema);
