import { Schema, model, Types } from 'mongoose';

export interface AuditLogDoc {
  _id: Types.ObjectId;
  adminId: Types.ObjectId;
  action: string;
  entity: string;
  entityId: Types.ObjectId | null;
  before: unknown;
  after: unknown;
  at: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const auditLogSchema = new Schema<AuditLogDoc>({
  adminId: { type: Schema.Types.ObjectId, required: true },
  action: { type: String, required: true },
  entity: { type: String, default: '' },
  entityId: { type: Schema.Types.ObjectId, default: null },
  before: { type: Schema.Types.Mixed, default: null },
  after: { type: Schema.Types.Mixed, default: null },
  at: { type: Date, default: Date.now }
}, { timestamps: true });

auditLogSchema.index({ adminId: 1, createdAt: -1 });
auditLogSchema.index({ entityId: 1 });

export const AuditLog = model<AuditLogDoc>('AuditLog', auditLogSchema);
