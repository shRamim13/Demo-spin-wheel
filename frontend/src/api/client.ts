export class GqlError extends Error {
  data: unknown;
  constructor(message: string, data: unknown) {
    super(message);
    this.data = data;
  }
}

export async function gql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await fetch('/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new GqlError(json.errors[0].message, json);
  }
  return json.data as T;
}

export const spinQ = `
  mutation spin($deviceHash: String!, $fingerprint: String, $playerId: ID) {
    spinWheel(deviceHash: $deviceHash, fingerprint: $fingerprint, playerId: $playerId) {
      success message identityAtSpin spinsRemainingToday prizeName
      reward {
        id claimToken status swapOffer campaignId expiresAt validityExpiresAt
        snapshot { type value points code maxDiscountCap allowedCategories validityDays }
      }
    }
  }`;

export const declineSwapQ = `
  mutation decline($claimToken: String!, $playerId: ID!) {
    declineSwap(claimToken: $claimToken, playerId: $playerId) {
      id status swapOffer
    }
  }`;

export const sendOtpQ = `
  mutation send($phone: String!) {
    sendOtp(phone: $phone) { success devOtp }
  }`;

export const loginQ = `
  mutation login($phone: String!, $otp: String!) {
    phoneLogin(phone: $phone, otp: $otp) {
      success message isNew
      player { id phone cycle { state } quota { spinsUsed } }
    }
  }`;

export const claimQ = `
  mutation claim($claimToken: String!, $phone: String, $otp: String, $playerId: ID, $optIn: Boolean) {
    claimReward(claimToken: $claimToken, phone: $phone, otp: $otp, playerId: $playerId, optIn: $optIn) {
      success message
      reward { id status claimToken campaignId claimedAt validityExpiresAt snapshot { type value points code } }
      player { id phone cycle { state } quota { spinsUsed } }
    }
  }`;

export const validateQ = `
  mutation validate($rewardId: ID!, $cartItems: [CartItemInput!]!) {
    validateReward(rewardId: $rewardId, cartItems: $cartItems) {
      valid reason subtotal discount finalTotal pointsToCredit
      lines { categoryId price quantity lineTotal discountApplied }
    }
  }`;

export const redeemQ = `
  mutation redeem($rewardId: ID!, $orderId: String!, $addressHash: String, $paymentMethod: String) {
    redeemReward(rewardId: $rewardId, orderId: $orderId, addressHash: $addressHash, paymentMethod: $paymentMethod) {
      id status orderId redeemedAt
      redeemMeta { paymentMethod }
    }
  }`;

export const deliverQ = `
  mutation deliver($orderId: String!, $mode: String!) {
    markOrderDelivered(orderId: $orderId, mode: $mode)
  }`;

export const meQ = `
  query me($playerId: ID!) {
    me(playerId: $playerId) {
      id phone verifiedAt marketingOptIn
      cycle { state activeRewardId }
      quota { spinsUsed }
    }
  }`;

export const adminRewardsQ = `
  query rewards($campaignId: ID!, $status: String) {
    adminRewards(campaignId: $campaignId, status: $status) {
      id status orderId claimedAt redeemedAt expiresAt
      snapshot { type value points code validityDays }
      delivery { deliveredAt pickedUpAt }
      redeemMeta { paymentMethod }
    }
  }`;

export const myRewardsQ = `
  query rewards($playerId: ID!) {
    myRewards(playerId: $playerId) {
      id status claimToken orderId claimedAt validityExpiresAt redeemedAt
      delivery { deliveredAt pickedUpAt }
      snapshot { type value points code maxDiscountCap allowedCategories validityDays }
    }
  }`;

export const activeCampaignQ = `
  query { activeCampaign {
    id name status killSwitch provisionalTtlHours
    limits { guestSpinsPerDay userSpinsPerDay deviceTotalSpinsPerDay claimsPerDevicePerDay }
    budget { dailyCapTaka usedTakaToday dailyPointsCap usedPointsToday }
  } }`;

export const adminStatsQ = `
  query { adminStats {
    campaignId spinsToday winsToday claimsToday redemptionsToday
    budgetUsedTakaToday budgetCapTaka pointsUsedToday pointsCap
    provisionalPending queuedPending totalPlayers killSwitch campaignStatus
    perPrize { prizeId name spinsWon claimed redeemed }
  } }`;

export const adminPrizesQ = `
  query prizes($campaignId: ID!) {
    adminPrizes(campaignId: $campaignId) {
      id name type value maxDiscountCap allowedCategories minOrderValue
      odds { guest registered }
      stock { total remaining dailyCap usedToday }
      validityDays active
    }
  }`;

export const pauseQ = `
  mutation pause($kill: Boolean!) {
    adminPause(kill: $kill) { id killSwitch status }
  }`;

export const upsertPrizeQ = `
  mutation upsert($input: PrizeInput!) {
    adminUpsertPrize(input: $input) { id name type active }
  }`;