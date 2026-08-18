import mongoose from 'mongoose';
import { config } from '../config/index';
import { Campaign } from '../models/campaign';
import { Prize } from '../models/prize';
import { Player } from '../models/player';
import { DeviceProfile } from '../models/deviceProfile';
import { cycleService } from '../services/cycleService';

export async function dailyReset() {
  const now = new Date();
  await Campaign.updateMany({}, { $set: { 'budget.usedTakaToday': 0, 'budget.usedPointsToday': 0, 'budget.resetAt': now } });
  await Prize.updateMany({}, { $set: { 'stock.usedToday': 0, 'stock.resetAt': now } });
  await DeviceProfile.updateMany({}, { $set: { 'counters.guestSpinsToday': 0, 'counters.totalSpinsToday': 0, 'counters.claimsToday': 0, 'counters.resetAt': now } });
  await Player.updateMany({}, { $set: { 'quota.spinsUsed': 0, 'quota.resetAt': now } });
  const expired = await cycleService.sweepExpired();
  console.log(`[dailyReset] counters reset, ${expired} expired rewards swept`);
}

if (require.main === module) {
  mongoose.connect(config.MONGO_URI).then(async () => {
    await dailyReset();
    await mongoose.disconnect();
  }).catch((e) => { console.error(e); process.exit(1); });
}
