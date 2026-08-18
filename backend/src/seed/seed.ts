import mongoose from 'mongoose';
import { config } from '../config/index';
import { Campaign } from '../models/campaign';
import { Prize } from '../models/prize';
import { Player } from '../models/player';
import { DeviceProfile } from '../models/deviceProfile';
import { SpinAttempt } from '../models/spinAttempt';
import { Reward } from '../models/reward';
import { AuditLog } from '../models/auditLog';

async function seed() {
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    Campaign.deleteMany({}),
    Prize.deleteMany({}),
    Player.deleteMany({}),
    DeviceProfile.deleteMany({}),
    SpinAttempt.deleteMany({}),
    Reward.deleteMany({}),
    AuditLog.deleteMany({})
  ]);

  const campaign = await Campaign.create({
    name: 'Walton Spin & Win — Mega Sale',
    status: 'ACTIVE',
    limits: {
      guestSpinsPerDay: 10,
      userSpinsPerDay: 5,
      deviceTotalSpinsPerDay: 40,
      claimsPerDevicePerDay: 5
    },
    provisionalTtlHours: 24,
    budget: { dailyCapTaka: 100000, usedTakaToday: 0, dailyPointsCap: 50000, usedPointsToday: 0 },
    killSwitch: false
  });

  const prizes = [
    {
      name: '20 Points', type: 'POINTS', value: 20, minOrderValue: 100,
      odds: { guest: 0.20, registered: 0.00 },
      stock: { total: 100000, remaining: 100000, dailyCap: 0 }, validityDays: 7
    },
    {
      name: '30 Points', type: 'POINTS', value: 30, minOrderValue: 150,
      odds: { guest: 0.16, registered: 0.00 },
      stock: { total: 100000, remaining: 100000, dailyCap: 0 }, validityDays: 7
    },
    {
      name: '50 Points', type: 'POINTS', value: 50, minOrderValue: 200,
      odds: { guest: 0.10, registered: 0.10 },
      stock: { total: 100000, remaining: 100000, dailyCap: 0 }, validityDays: 7
    },
    {
      name: '100 Points', type: 'POINTS', value: 100, minOrderValue: 300,
      odds: { guest: 0.04, registered: 0.10 },
      stock: { total: 50000, remaining: 50000, dailyCap: 0 }, validityDays: 7
    },
    {
      name: '200 Taka Coupon', type: 'FIXED_DISCOUNT', value: 200, minOrderValue: 1000,
      odds: { guest: 0.00, registered: 0.20 },
      stock: { total: 2000, remaining: 2000, dailyCap: 0 }, validityDays: 15
    },
    {
      name: '20% Category Coupon', type: 'PERCENT_DISCOUNT', value: 20,
      maxDiscountCap: 500, minOrderValue: 500, allowedCategories: ['electronics', 'mobile'],
      odds: { guest: 0.00, registered: 0.15 },
      stock: { total: 2000, remaining: 2000, dailyCap: 0 }, validityDays: 30
    },
    {
      name: 'Free Delivery', type: 'FREE_DELIVERY', value: 100, minOrderValue: 300,
      odds: { guest: 0.00, registered: 0.12 },
      stock: { total: 2000, remaining: 2000, dailyCap: 0 }, validityDays: 7
    },
    {
      name: 'Walton Power Bank', type: 'GIFT', value: 1200, minOrderValue: 2000,
      odds: { guest: 0.00, registered: 0.08 },
      stock: { total: 50, remaining: 50, dailyCap: 10 }, validityDays: 30
    }
  ];

  const created = await Prize.insertMany(
    prizes.map((p) => ({ campaignId: campaign._id, active: true, ...p }))
  );

  console.log(`[seed] campaign=${campaign._id} prizes=${created.length}`);
  console.table(prizes.map((p) => ({
    name: p.name,
    guestOdds: p.odds.guest,
    regOdds: p.odds.registered,
    stock: p.stock.total
  })));
  await mongoose.disconnect();
}

seed().catch((e) => { console.error('[seed]', e); process.exit(1); });
