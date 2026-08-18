import mongoose from 'mongoose';
import { config } from '../src/config/index';
import { Prize } from '../src/models/prize';
import { Player } from '../src/models/player';
import { DeviceProfile } from '../src/models/deviceProfile';
import { Reward } from '../src/models/reward';
import { genClaimToken } from '../src/utils/validators';
import { hashDevice } from '../src/utils/device';

const URL = process.env.TEST_URL || 'http://127.0.0.1:4000/graphql';

let pass = 0;
let fail = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    failures.push(name);
    console.log(`  FAIL  ${name} ${detail}`);
  }
}

async function gql(query: string, variables: Record<string, unknown> = {}) {
  const res = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables })
  });
  const json: any = await res.json();
  if (json.errors && json.errors.length > 0) {
    const err: any = new Error(json.errors[0].message);
    err.graphql = json;
    throw err;
  }
  return json.data;
}

const spinQ = `
  mutation spin($deviceHash: String!, $fingerprint: String, $playerId: ID) {
    spinWheel(deviceHash: $deviceHash, fingerprint: $fingerprint, playerId: $playerId) {
      success message spinsRemainingToday identityAtSpin prizeName
      reward { id claimToken status swapOffer campaignId deviceProfileId snapshot { type value points code } expiresAt }
    }
  }`;

const spin = (deviceHash: string, fingerprint: string, playerId?: string) =>
  gql(spinQ, { deviceHash, fingerprint, playerId });

async function spinUntilWin(deviceHash: string, opts: { playerId?: string; label: string; max?: number }) {
  const max = opts.max || 10;
  for (let i = 1; i <= max; i++) {
    const data = await spin(deviceHash, `auto-${opts.label}-${i}-${Date.now()}`, opts.playerId);
    if (data.spinWheel.reward) return data.spinWheel;
  }
  throw new Error(`No win within ${max} spins for ${opts.label}`);
}

async function main() {
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 5000 });

  console.log('\n--- T1: Guest spin x10, 11th blocked ---');
  {
    const device = 'guest-t1';
    for (let i = 1; i <= 10; i++) {
      const d = await spin(device, 'fixed-fingerprint');
      check(`guest spin #${i} allowed`, d.spinWheel.success === true);
    }
    let blocked = false;
    try {
      await spin(device, 'fixed-fingerprint');
    } catch (e: any) {
      blocked = /Guest daily spin limit/.test(e.message);
      console.log(`  11th spin: ${e.message}`);
    }
    check('11th guest spin blocked', blocked);
  }

  console.log('\n--- T2: Guest win -> PROVISIONAL -> OTP claim -> CLAIMED ---');
  let playerA: any = null;
  let activeReward: any = null;
  {
    const device = 'guest-t2';
    const win = await spinUntilWin(device, { label: 't2' });
    check('guest win is PROVISIONAL', win.reward.status === 'PROVISIONAL', win.reward.status);
    check('guest win has expiresAt (TTL)', !!win.reward.expiresAt);
    check('guest sees claimToken', !!win.reward.claimToken);
    await gql('mutation { sendOtp(phone: "+8801711111111") { success } }');
    const claim = await gql(
      `mutation claim($token: String!, $phone: String!, $otp: String!, $optIn: Boolean) {
        claimReward(claimToken: $token, phone: $phone, otp: $otp, optIn: $optIn) {
          success message reward { id status claimToken campaignId } player { id phone cycle { state } }
        }
      }`,
      { token: win.reward.claimToken, phone: '01711111111', otp: '123456', optIn: true }
    );
    check('claim succeeded', claim.claimReward.success === true, claim.claimReward.message);
    check('reward now CLAIMED', claim.claimReward.reward.status === 'CLAIMED');
    check('player auto-created + HOLDING', claim.claimReward.player.cycle.state === 'HOLDING');
    playerA = claim.claimReward.player;
    activeReward = claim.claimReward.reward;
  }

  console.log('\n--- T4: HOLDING -> spin ok, win yields WAITING or SWAP OFFER (no override, no queue) ---');
  {
    const device = 'reg-t4';
    let waiting = false;
    let offer: any = null;
    for (let i = 1; i <= 6 && !waiting && !offer; i++) {
      const d = await spin(device, `t4-${i}-${Date.now()}`, playerA.id);
      if (d.spinWheel.reward) {
        if (d.spinWheel.reward.swapOffer) {
          offer = d.spinWheel.reward;
        } else {
          check('no plain new reward while HOLDING', false, `got ${d.spinWheel.reward.status}`);
          break;
        }
      }
      waiting = /already have an active reward/i.test(d.spinWheel.message);
    }
    check('win while HOLDING -> waiting/options or swap offer (not queued)', waiting || !!offer);
    const anyQueued = await Reward.countDocuments({ playerId: playerA.id, status: 'QUEUED' });
    check('no QUEUED rewards created for player', anyQueued === 0, `queued=${anyQueued}`);
    if (offer) {
      const dec = await gql(`mutation { declineSwap(claimToken: "${offer.claimToken}", playerId: "${playerA.id}") { id status } }`);
      check('declineSwap -> offer REVOKED', dec.declineSwap.status === 'REVOKED');
      const still = await Reward.findById(activeReward.id);
      check('declining keeps previous reward CLAIMED', !!still && still.status === 'CLAIMED', still?.status || 'missing');
    }
  }

  console.log('\n--- T5: Redeem via PayPay -> LOCKED -> no spins ---');
  {
    const device = 'reg-t5';
    const v = await gql(
      `mutation { validateReward(rewardId: "${activeReward.id}", cartItems: [{ categoryId: "electronics", price: 5000, quantity: 1 }]) { valid subtotal finalTotal } }`
    );
    check('validateReward valid', v.validateReward.valid === true, v.validateReward.reason);
    const orderId = 'ORD-TEST-1';
    const r = await gql(
      `mutation { redeemReward(rewardId: "${activeReward.id}", orderId: "${orderId}", addressHash: "h1", paymentMethod: "PAYPAY") { status orderId redeemMeta { paymentMethod } } }`
    );
    check('redeem -> REDEEMED', r.redeemReward.status === 'REDEEMED');
    check('payment method recorded as PAYPAY', r.redeemReward.redeemMeta.paymentMethod === 'PAYPAY', JSON.stringify(r.redeemReward.redeemMeta));
    let lockedSpin = false;
    try {
      await spin(device, 't5-locked', playerA.id);
    } catch (e: any) {
      lockedSpin = /locked/i.test(e.message);
    }
    check('LOCKED player cannot spin', lockedSpin);
  }

  console.log('\n--- T6: markOrderDelivered -> OPEN + spin again ---');
  {
    const ok = await gql(`mutation { markOrderDelivered(orderId: "ORD-TEST-1", mode: "DELIVERED") }`);
    check('delivery unlocks', ok.markOrderDelivered === true);
    await Player.updateOne({ _id: playerA.id }, { $set: { 'quota.spinsUsed': 0, 'quota.resetAt': new Date() } });
    const d = await spin('reg-t6', 't6-1', playerA.id);
    check('OPEN player spins again after delivery', d.spinWheel.success === true && d.spinWheel.identityAtSpin === 'REGISTERED');
  }

  console.log('\n--- T3: Registered 5 spins/day + better odds ---');
  {
    await Player.updateOne({ _id: playerA.id }, { $set: { 'quota.spinsUsed': 0, 'quota.resetAt': new Date() } });
    const device = 'reg-t3';
    for (let i = 1; i <= 5; i++) {
      const d = await spin(device, `t3-${i}-${Date.now()}`, playerA.id);
      check(`registered spin #${i} allowed`, d.spinWheel.success === true);
    }
    let blocked = false;
    try {
      await spin(device, 't3-6', playerA.id);
    } catch (e: any) {
      blocked = /Registered daily spin limit/.test(e.message);
    }
    check('6th registered spin blocked', blocked);
    const prizes: any = await gql(
      `query { adminPrizes(campaignId: "${activeReward.campaignId}") { name type odds { guest registered } } }`
    );
    const sum = (key: string) => prizes.adminPrizes.reduce((s: number, p: any) => s + (p.odds as any)[key], 0);
    check('registered odds profile better than guest', sum('registered') > sum('guest'), `guest=${sum('guest')} reg=${sum('registered')}`);
  }

  console.log('\n--- T7: Points never make cart negative ---');
  {
    const device = 'guest-t7';
    const win = await spinUntilWin(device, { label: 't7' });
    if (win.reward.snapshot.type !== 'POINTS') {
      check('points reward won', false, 'won non-points as guest');
    } else {
      await gql('mutation { sendOtp(phone: "01722222222") { success } }');
      const claim = await gql(
        `mutation { claimReward(claimToken: "${win.reward.claimToken}", phone: "01722222222", otp: "123456") { reward { id status snapshot { points } } } }`
      );
      const rid = claim.claimReward.reward.id;
      const points = claim.claimReward.reward.snapshot.points;
      const cart = [{ categoryId: 'groceries', price: 1000, quantity: 1 }];
      const v = await gql(
        `mutation { validateReward(rewardId: "${rid}", cartItems: [{ categoryId: "groceries", price: 1000, quantity: 1 }]) { valid discount pointsToCredit finalTotal } }`
      );
      const expectedCredit = Math.min(points, 333);
      check('points floored to cart (1000tk -> min(points,333))', v.validateReward.pointsToCredit === expectedCredit && v.validateReward.discount === expectedCredit * 3, JSON.stringify(v.validateReward));
      check('finalTotal never negative', v.validateReward.finalTotal >= 0 && v.validateReward.finalTotal === 1000 - expectedCredit * 3, JSON.stringify(v.validateReward));
      const v2 = await gql(
        `mutation { validateReward(rewardId: "${rid}", cartItems: [{ categoryId: "groceries", price: 500, quantity: 1 }]) { valid discount pointsToCredit finalTotal } }`
      );
      check('points credit capped at value', v2.validateReward.pointsToCredit <= points, JSON.stringify(v2.validateReward));
      check('big cart: discount never exceeds subtotal', v2.validateReward.finalTotal >= 0, JSON.stringify(v2.validateReward));
    }
  }

  console.log('\n--- T8: Category coupon only on its category ---');
  {
    const device = 'guest-t8';
    const win = await spinUntilWin(device, { label: 't8' });
    await gql('mutation { sendOtp(phone: "01733333333") { success } }');
    const claim = await gql(
      `mutation { claimReward(claimToken: "${win.reward.claimToken}", phone: "01733333333", otp: "123456") { reward { id campaignId } player { id } } }`
    );
    const playerC = claim.claimReward.player;
    await gql(`mutation { csManualUnlock(playerId: "${playerC.id}", reason: "test setup") }`);
    const percentPrize: any = await Prize.findOne({ type: 'PERCENT_DISCOUNT', active: true });
    const deviceC = (await DeviceProfile.findById(win.reward.deviceProfileId))!;
    const token = genClaimToken();
    const fake = await Reward.create({
      campaignId: win.reward.campaignId,
      prizeId: percentPrize._id,
      playerId: null,
      deviceProfileId: deviceC._id,
      claimToken: token,
      status: 'PROVISIONAL',
      snapshot: {
        type: percentPrize.type,
        value: percentPrize.value,
        points: 0,
        code: null,
        maxDiscountCap: percentPrize.maxDiscountCap,
        allowedCategories: percentPrize.allowedCategories,
        minOrderValue: percentPrize.minOrderValue,
        validityDays: percentPrize.validityDays
      },
      expiresAt: new Date(Date.now() + 3600 * 1000)
    });
    await gql('mutation { sendOtp(phone: "01733333333") { success } }');
    const c2 = await gql(
      `mutation { claimReward(claimToken: "${token}", phone: "01733333333", otp: "123456") { reward { id } } }`
    );
    const rid = c2.claimReward.reward.id;
    const vBad = await gql(
      `mutation { validateReward(rewardId: "${rid}", cartItems: [{ categoryId: "groceries", price: 1000, quantity: 1 }]) { valid reason } }`
    );
    check('non-category cart rejected', vBad.validateReward.valid === false, vBad.validateReward.reason);
    const vGood = await gql(
      `mutation { validateReward(rewardId: "${rid}", cartItems: [{ categoryId: "electronics", price: 1000, quantity: 1 }]) { valid discount finalTotal } }`
    );
    check('category cart accepted + capped', vGood.validateReward.valid === true && vGood.validateReward.discount === 200, JSON.stringify(vGood.validateReward));
    await fake.deleteOne();
  }

  console.log('\n--- T9: Kill switch stops wheel ---');
  {
    await gql('mutation { adminPause(kill: true) { killSwitch } }');
    let stopped = false;
    try {
      await spin('guest-t9', 't9-1');
    } catch (e: any) {
      stopped = /stopped/i.test(e.message);
    }
    check('wheel stopped when kill switch on', stopped);
    await gql('mutation { adminPause(kill: false) { killSwitch } }');
    const d = await spin('guest-t9', 't9-2');
    check('wheel spins again after kill off', d.spinWheel.success === true);
  }

  console.log('\n--- T10: Phone auth — random OTP, separate profiles ---');
  const authPhone = '01744444444';
  const authPhone2 = '01755555555';
  {
    const s1 = await gql(`mutation { sendOtp(phone: "${authPhone}") { success devOtp } }`);
    const s2 = await gql(`mutation { sendOtp(phone: "${authPhone2}") { success devOtp } }`);
    check('sendOtp returns devOtp in dev', typeof s1.sendOtp.devOtp === 'string' && s1.sendOtp.devOtp.length === 6, JSON.stringify(s1.sendOtp));
    const l1 = await gql(`mutation { phoneLogin(phone: "${authPhone}", otp: "${s1.sendOtp.devOtp}") { success isNew player { id cycle { state } } } }`);
    check('phoneLogin creates new player', l1.phoneLogin.success === true && l1.phoneLogin.isNew === true);
    const s1b = await gql(`mutation { sendOtp(phone: "${authPhone}") { success devOtp } }`);
    const l2 = await gql(`mutation { phoneLogin(phone: "${authPhone}", otp: "${s1b.sendOtp.devOtp}") { success isNew player { id } } }`);
    check('second login = same profile (not new)', l2.phoneLogin.success === true && l2.phoneLogin.isNew === false && l2.phoneLogin.player.id === l1.phoneLogin.player.id);
    const l3 = await gql(`mutation { phoneLogin(phone: "${authPhone2}", otp: "${s2.sendOtp.devOtp}") { player { id } } }`);
    check('each phone gets its own profile', l3.phoneLogin.player.id !== l1.phoneLogin.player.id);
    let badOtp = false;
    try {
      await gql(`mutation { sendOtp(phone: "01766666666") { success } }`);
      await gql(`mutation { phoneLogin(phone: "01766666666", otp: "000000") { success } }`);
    } catch (e: any) {
      badOtp = /invalid otp/i.test(e.message);
    }
    check('wrong OTP rejected', badOtp);
  }

  console.log('\n--- T11: Admin delivers orders (admin power) ---');
  let adminOrderId = '';
  {
    const device = 'order-admin';
    const win = await spinUntilWin(device, { label: 'order-admin' });
    await gql(`mutation { sendOtp(phone: "${authPhone}") { success } }`);
    const claim = await gql(
      `mutation { claimReward(claimToken: "${win.reward.claimToken}", phone: "${authPhone}", otp: "123456") { player { id cycle { state } } } }`
    );
    check('order flow: player HOLDING after claim', claim.claimReward.player.cycle.state === 'HOLDING');
    const cart = [{ categoryId: 'electronics', price: 10000, quantity: 1 }];
    const val = await gql(
      `mutation { validateReward(rewardId: "${win.reward.id}", cartItems: [{ categoryId: "electronics", price: 10000, quantity: 1 }]) { valid discount } }`
    );
    check('order flow: cart validates', val.validateReward.valid === true);
    adminOrderId = `ADM-${Date.now()}`;
    const red = await gql(
      `mutation { redeemReward(rewardId: "${win.reward.id}", orderId: "${adminOrderId}") { id status orderId } }`
    );
    check('order flow: reward REDEEMED with orderId', red.redeemReward.orderId === adminOrderId && red.redeemReward.status === 'REDEEMED');
    const list = await gql(
      `query { adminRewards(campaignId: "${win.reward.campaignId}", status: "REDEEMED") { orderId status } }`
    );
    const found = list.adminRewards.some((r: any) => r.orderId === adminOrderId);
    check('adminRewards lists the pending order', found, JSON.stringify(list.adminRewards.slice(0, 5)));
    const del = await gql(`mutation { markOrderDelivered(orderId: "${adminOrderId}", mode: "DELIVERED") }`);
    check('admin marks order delivered', del.markOrderDelivered === true);
    const after = await gql(
      `query { adminRewards(campaignId: "${win.reward.campaignId}", status: "REDEEMED") { orderId } }`
    );
    check('delivered order leaves pending list', !after.adminRewards.some((r: any) => r.orderId === adminOrderId));
    const spinAgain = await spin('order-admin', `order-admin-replay-${Date.now()}`, claim.claimReward.player.id);
    check('cycle OPEN again after delivery', spinAgain.spinWheel.identityAtSpin === 'REGISTERED' && spinAgain.spinWheel.success === true);
  }

  console.log('\n--- T12: Guest 10/day + device 40/day hard limits ---');
  {
    let blockedDev = false;
    try {
      await DeviceProfile.create({
        deviceHash: hashDevice('limit-40'),
        ips: [],
        counters: { guestSpinsToday: 0, totalSpinsToday: 40, claimsToday: 0, resetAt: new Date() }
      });
      await gql(spinQ, { deviceHash: 'limit-40' });
    } catch (e: any) {
      blockedDev = /device daily spin limit/i.test(e.message);
    }
    check('device total 40/day enforced', blockedDev);
    let guestBlocked = false;
    try {
      for (let i = 1; i <= 12; i++) await gql(spinQ, { deviceHash: 'guest-limit-dev' });
    } catch (e: any) {
      guestBlocked = /guest daily spin limit/i.test(e.message);
    }
    check('guest 10/day enforced (11th blocked)', guestBlocked);
  }

  console.log('\n--- T13: Guest unclaimed win overridden by next win (try your luck) ---');
  let overrideOldToken = '';
  {
    let w1: any = null;
    let i = 0;
    for (; i < 8 && !w1; i++) {
      const d = await spin('guest-t13', 't13f');
      if (d.spinWheel.reward) w1 = d.spinWheel.reward;
    }
    check('guest first win recorded', !!w1);
    if (w1) {
      overrideOldToken = w1.claimToken;
      let w2: any = null;
      for (; !w2 && i < 10; i++) {
        const d = await spin('guest-t13', 't13f');
        if (d.spinWheel.reward) w2 = d.spinWheel.reward;
      }
      check('second guest win replaces first', !!w2 && w2.claimToken !== overrideOldToken, w2 ? w2.claimToken : 'no second win');
      const dbOld = await Reward.findOne({ claimToken: overrideOldToken });
      check('previous win revoked', !!dbOld && dbOld.status === 'REVOKED', dbOld?.status || 'missing');
    }
  }

  console.log('\n--- T14: Registered (OPEN, unclaimed win) also gets override ---');
  {
    const d0 = await gql(`mutation { sendOtp(phone: "01777777777") { success devOtp } }`);
    const login = await gql(`mutation { phoneLogin(phone: "01777777777", otp: "${d0.sendOtp.devOtp}") { player { id } } }`);
    const pid = login.phoneLogin.player.id;
    let w1: any = null;
    let i = 0;
    for (; i < 4 && !w1; i++) {
      const d = await spin('reg-t14', 't14f', pid);
      if (d.spinWheel.reward) w1 = d.spinWheel.reward;
    }
    check('registered first unclaimed win recorded', !!w1);
    if (w1) {
      let w2: any = null;
      for (; !w2 && i < 5; i++) {
        const d = await spin('reg-t14', 't14f', pid);
        if (d.spinWheel.reward) w2 = d.spinWheel.reward;
      }
      check('registered second win replaces unclaimed first', !!w2 && w2.claimToken !== w1.claimToken, w2 ? w2.claimToken : 'no second win');
      const dbOld = await Reward.findOne({ claimToken: w1.claimToken });
      check('previous registered win revoked', !!dbOld && dbOld.status === 'REVOKED', dbOld?.status || 'missing');
    }
  }

  console.log('\n--- T15: registered (OPEN) claims a win instantly without OTP + ownership guard ---');
  {
    const dev = 'reg-t15';
    let w: any = null;
    await Player.updateOne({ _id: playerA.id }, { $set: { 'quota.spinsUsed': 0, 'quota.resetAt': new Date() } });
    for (let i = 0; i < 6 && !w; i++) {
      const d = await spin(dev, `t15-${i}-${Date.now()}`, playerA.id);
      if (d.spinWheel.reward) w = d.spinWheel.reward;
    }
    check('registered win after delivery', !!w);
    if (w) {
      const thiefT = await gql(`mutation { sendOtp(phone: "01899999991") { success devOtp } }`);
      const th = await gql(`mutation { phoneLogin(phone: "01899999991", otp: "${thiefT.sendOtp.devOtp}") { player { id } } }`);
      const thId = th.phoneLogin.player.id;
      let blocked = false;
      try {
        await gql(`mutation { claimReward(claimToken: "${w.claimToken}", playerId: "${thId}") { reward { id status } } }`);
      } catch (e: any) {
        blocked = /belongs to another account/i.test(e.message);
      }
      check('another player cannot claim your win via playerId', blocked);

      const c = await gql(`mutation { claimReward(claimToken: "${w.claimToken}", playerId: "${playerA.id}") { success reward { id status } player { cycle { state } } } }`);
      check('no-OTP claim via playerId works', c.claimReward.reward.status === 'CLAIMED' && c.claimReward.player.cycle.state === 'HOLDING');
    } else {
      console.log('  [skip] no registered win to claim');
    }
  }

  console.log('\n--- T16: different-type win while HOLDING -> swap offer -> accept replaces (else waits) ---');
  {
    const phoneB = '01833333333';
    const sB = await gql(`mutation { sendOtp(phone: "${phoneB}") { success devOtp } }`);
    let gw: any = null;
    for (let i = 0; i < 12 && !gw; i++) {
      const d = await spin('swap-dev', `sw-${i}-${Date.now()}`);
      if (d.spinWheel.reward) gw = d.spinWheel.reward;
    }
    check('guest win for player B', !!gw);
    if (!gw) {
      console.log('  [skip] no guest win');
    } else {
      const cB = await gql(`mutation { claimReward(claimToken: "${gw.claimToken}", phone: "${phoneB}", otp: "${sB.sendOtp.devOtp}") { player { id cycle { state } } reward { id snapshot { type } } } }`);
      const pidB = cB.claimReward.player.id;
      const oldId = cB.claimReward.reward.id;
      await Player.updateOne({ _id: pidB }, { $set: { 'quota.spinsUsed': 0, 'quota.resetAt': new Date() } });

      let sameTypeSeen = false;
      let offer: any = null;
      for (let i = 0; i < 8 && !(sameTypeSeen && offer); i++) {
        await Player.updateOne({ _id: pidB }, { $set: { 'quota.spinsUsed': 0, 'quota.resetAt': new Date() } });
        const d = await spin('swap-dev', `swb-${i}-${Date.now()}`, pidB);
        if (d.spinWheel.reward) {
          if (d.spinWheel.reward.swapOffer) offer = d.spinWheel.reward;
          else if (d.spinWheel.reward.snapshot.type === cB.claimReward.reward.snapshot.type) sameTypeSeen = true;
        } else if (/already have an active reward of this type/i.test(d.spinWheel.message)) {
          sameTypeSeen = true;
        }
      }
      if (!sameTypeSeen) console.log('  [note] same-type outcome not observed');
      if (offer) {
        let pendMsg = '';
        let createdWhilePending: any = null;
        for (let i = 0; i < 8 && !pendMsg; i++) {
          await Player.updateOne({ _id: pidB }, { $set: { 'quota.spinsUsed': 0, 'quota.resetAt': new Date() } });
          const p2 = await spin('swap-dev', `swb-p${i}-${Date.now()}`, pidB);
          if (p2.spinWheel.reward) createdWhilePending = p2.spinWheel.reward;
          if (/swap offer pending/i.test(p2.spinWheel.message)) pendMsg = p2.spinWheel.message;
        }
        check('spins blocked while swap offer pending', !!pendMsg && !createdWhilePending, pendMsg || 'no offer-pending spin seen');
        const acc = await gql(`mutation { claimReward(claimToken: "${offer.claimToken}", playerId: "${pidB}") { success reward { id status } } }`);
        check('accept swap -> new reward CLAIMED', acc.claimReward.reward.status === 'CLAIMED', acc.claimReward.reward.status);
        const oldDoc = await Reward.findById(oldId);
        check('accept swap -> previous reward REVOKED', !!oldDoc && oldDoc.status === 'REVOKED', oldDoc?.status || 'missing');
        const pl = await Player.findById(pidB);
        check('cycle points at swapped reward', !!pl && pl.cycle.activeRewardId?.equals(acc.claimReward.reward.id) === true);
      } else {
        console.log('  [skip] no different-type win observed');
      }
    }
  }

  console.log(`\n========== RESULT: ${pass} passed, ${fail} failed ==========`);
  if (failures.length) console.log('Failures:', failures.join(' | '));
  await mongoose.disconnect();
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error('Test crashed:', e);
  process.exit(1);
});
