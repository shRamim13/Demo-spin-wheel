import { GraphQLScalarType, Kind } from 'graphql';
import { Reward } from '../models/reward';
import { Player } from '../models/player';
import { Campaign } from '../models/campaign';
import { spinService } from '../services/spinService';
import { claimService } from '../services/claimService';
import { authService } from '../services/authService';
import { redeemService } from '../services/redeemService';
import { cycleService } from '../services/cycleService';
import { adminService } from '../services/adminService';
import { otpService } from '../services/otpService';
import { rateLimit } from '../utils/rateLimit';
import { Types } from 'mongoose';

const ADMIN_ID = new Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa');

const DateScalar = new GraphQLScalarType({
  name: 'Date',
  description: 'ISO-8601 date string',
  serialize(value) {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string' || typeof value === 'number') return new Date(value).toISOString();
    return null;
  },
  parseValue(value) {
    return new Date(value as string | number);
  },
  parseLiteral(ast) {
    if (ast.kind === Kind.STRING || ast.kind === Kind.INT) return new Date(ast.value);
    return null;
  }
});

const resolvers: Record<string, unknown> = {
  Date: DateScalar,
  Query: {
    activeCampaign: () => Campaign.findOne({ status: 'ACTIVE' as const }).sort({ createdAt: -1 }),
    me: (args: { playerId: string }) => Player.findById(args.playerId),
    myRewards: (args: { playerId: string }) => Reward.find({ playerId: args.playerId }).sort({ createdAt: -1 }),
    adminStats: () => adminService.adminStats(ADMIN_ID),
    adminPrizes: (args: { campaignId: string }) => adminService.adminPrizes({ campaignId: args.campaignId }, ADMIN_ID),
    adminRewards: (args: { campaignId: string; status?: string }) =>
      adminService.adminRewards(args.campaignId, args.status)
  },
  Mutation: {
    spinWheel: async (args: { deviceHash: string; fingerprint?: string; playerId?: string }, context: { ip?: string }) => {
      const rl = rateLimit.allow(context.ip || '', 30, 60 * 60 * 1000);
      if (!rl.allowed) throw new Error('Too many requests from this IP — try again later');
      return spinService.spinWheel({
        deviceHash: args.deviceHash,
        fingerprint: args.fingerprint,
        playerId: args.playerId
      }, { ip: context.ip });
    },
    sendOtp: (args: { phone: string }) => otpService.sendOtp(args.phone),
    phoneLogin: (args: { phone: string; otp: string }) => authService.phoneLogin(args),
    claimReward: (args: { claimToken: string; phone?: string; otp?: string; playerId?: string; optIn?: boolean }) =>
      claimService.claimReward({ claimToken: args.claimToken, phone: args.phone, otp: args.otp, playerId: args.playerId, optIn: args.optIn }),
    declineSwap: (args: { claimToken: string; playerId: string }) => claimService.declineSwap(args),
    validateReward: (args: { rewardId: string; cartItems: { categoryId: string; price: number; quantity: number }[] }) =>
      redeemService.validateReward({ rewardId: args.rewardId, cartItems: args.cartItems }),
    redeemReward: (args: { rewardId: string; orderId: string; addressHash?: string; paymentMethod?: string }) =>
      redeemService.redeemReward({ rewardId: args.rewardId, orderId: args.orderId, addressHash: args.addressHash, paymentMethod: args.paymentMethod }),
    markOrderDelivered: (args: { orderId: string; mode: string }) =>
      cycleService.markOrderDelivered({ orderId: args.orderId, mode: args.mode as 'DELIVERED' | 'PICKED_UP' }),
    csManualUnlock: (args: { playerId: string; reason: string }) =>
      adminService.csManualUnlock({ playerId: args.playerId, reason: args.reason }, ADMIN_ID),
    adminUpsertPrize: (args: { input: unknown }) => adminService.adminUpsertPrize(args as never, ADMIN_ID),
    adminSetCampaign: (args: { input: unknown }) => adminService.adminSetCampaign(args as never, ADMIN_ID),
    adminPause: (args: { kill: boolean }) => adminService.adminPause({ kill: args.kill }, ADMIN_ID)
  }
};

export default resolvers;
