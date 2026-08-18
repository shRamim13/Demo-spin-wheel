import { buildSchema, GraphQLSchema } from 'graphql';

export const schema: GraphQLSchema = buildSchema(`
  scalar Date

  enum PrizeType {
    POINTS
    FIXED_DISCOUNT
    PERCENT_DISCOUNT
    FREE_DELIVERY
    GIFT
    NO_PRIZE
  }

  enum RewardStatus {
    PROVISIONAL
    QUEUED
    CLAIMED
    REDEEMED
    EXPIRED
    REVOKED
  }

  enum CycleState {
    OPEN
    HOLDING
    LOCKED
  }

  enum CampaignStatus {
    ACTIVE
    PAUSED
    ENDED
  }

  type Limits {
    guestSpinsPerDay: Int
    userSpinsPerDay: Int
    deviceTotalSpinsPerDay: Int
    claimsPerDevicePerDay: Int
  }

  type CampaignBudget {
    dailyCapTaka: Float
    usedTakaToday: Float
    dailyPointsCap: Int
    usedPointsToday: Int
    resetAt: Date
  }

  type Campaign {
    id: ID!
    name: String
    status: CampaignStatus
    startDate: Date
    endDate: Date
    limits: Limits
    provisionalTtlHours: Int
    budget: CampaignBudget
    killSwitch: Boolean
  }

  type PrizeOdds {
    guest: Float
    registered: Float
  }

  type PrizeStock {
    total: Int
    remaining: Int
    dailyCap: Int
    usedToday: Int
    resetAt: Date
  }

  type Prize {
    id: ID!
    campaignId: ID!
    name: String
    type: PrizeType
    value: Float
    maxDiscountCap: Float
    allowedCategories: [String]
    minOrderValue: Float
    odds: PrizeOdds
    stock: PrizeStock
    validityDays: Int
    active: Boolean
  }

  type PlayerCycle {
    state: CycleState
    activeRewardId: ID
    queuedRewardId: ID
  }

  type PlayerQuota {
    spinsUsed: Int
    resetAt: Date
  }

  type Player {
    id: ID!
    phone: String
    email: String
    verifiedAt: Date
    marketingOptIn: Boolean
    externalUserId: String
    deviceHashes: [String]
    cycle: PlayerCycle
    quota: PlayerQuota
  }

  type DeviceCounters {
    guestSpinsToday: Int
    totalSpinsToday: Int
    claimsToday: Int
    resetAt: Date
  }

  type DeviceProfile {
    id: ID!
    deviceHash: String
    ips: [String]
    linkedPhones: [String]
    counters: DeviceCounters
    riskFlags: [String]
    lastSeenAt: Date
  }

  type SpinAttempt {
    id: ID!
    campaignId: ID!
    playerId: ID
    deviceProfileId: ID!
    identityAtSpin: String
    prizeId: ID
    result: String
    rewardId: ID
    createdAt: Date
  }

  type RewardSnapshot {
    type: PrizeType
    value: Float
    points: Int
    code: String
    maxDiscountCap: Float
    allowedCategories: [String]
    validityDays: Int
  }

  type RewardDelivery {
    deliveredAt: Date
    pickedUpAt: Date
    returnedAt: Date
    refundedAt: Date
  }

  type RewardMeta {
    addressHash: String
    paymentRef: String
    paymentMethod: String
  }

  type Reward {
    id: ID!
    campaignId: ID!
    prizeId: ID!
    playerId: ID
    deviceProfileId: ID!
    claimToken: String
    status: RewardStatus
    swapOffer: Boolean
    snapshot: RewardSnapshot
    expiresAt: Date
    claimedAt: Date
    validityExpiresAt: Date
    redeemedAt: Date
    orderId: String
    delivery: RewardDelivery
    redeemMeta: RewardMeta
  }

  type SpinResult {
    success: Boolean
    message: String
    spinAttemptId: ID
    identityAtSpin: String
    reward: Reward
    prizeName: String
    spinsRemainingToday: Int
  }

  type ClaimResult {
    success: Boolean
    message: String
    reward: Reward
    player: Player
  }

  type OtpResult {
    success: Boolean
    devOtp: String
  }

  type AuthResult {
    success: Boolean
    message: String
    isNew: Boolean
    player: Player
  }

  type CartLineResult {
    categoryId: String
    price: Float
    quantity: Int
    lineTotal: Float
    discountApplied: Float
  }

  type ValidateResult {
    valid: Boolean
    reason: String
    subtotal: Float
    discount: Float
    finalTotal: Float
    pointsToCredit: Int
    lines: [CartLineResult]
  }

  type StatsPrizeRow {
    prizeId: ID
    name: String
    spinsWon: Int
    claimed: Int
    redeemed: Int
    budgetSpentTaka: Float
  }

  type Stats {
    campaignId: ID
    spinsToday: Int
    winsToday: Int
    claimsToday: Int
    redemptionsToday: Int
    budgetUsedTakaToday: Float
    budgetCapTaka: Float
    pointsUsedToday: Int
    pointsCap: Int
    provisionalPending: Int
    queuedPending: Int
    totalPlayers: Int
    killSwitch: Boolean
    campaignStatus: String
    perPrize: [StatsPrizeRow]
  }

  input CartItemInput {
    categoryId: String!
    price: Float!
    quantity: Int!
  }

  input PrizeOddsInput {
    guest: Float!
    registered: Float!
  }

  input PrizeStockInput {
    total: Int!
    dailyCap: Int!
  }

  input PrizeInput {
    id: ID
    campaignId: ID!
    name: String!
    type: PrizeType!
    value: Float!
    maxDiscountCap: Float
    allowedCategories: [String]
    minOrderValue: Float
    odds: PrizeOddsInput!
    stock: PrizeStockInput!
    validityDays: Int
    active: Boolean
  }

  input LimitsInput {
    guestSpinsPerDay: Int
    userSpinsPerDay: Int
    deviceTotalSpinsPerDay: Int
    claimsPerDevicePerDay: Int
  }

  input BudgetInput {
    dailyCapTaka: Float
    dailyPointsCap: Int
  }

  input CampaignInput {
    id: ID
    name: String
    status: CampaignStatus
    startDate: Date
    endDate: Date
    limits: LimitsInput
    provisionalTtlHours: Int
    budget: BudgetInput
    killSwitch: Boolean
  }

  type Query {
    activeCampaign: Campaign
    me(playerId: ID!): Player
    myRewards(playerId: ID!): [Reward]
    adminStats: Stats
    adminPrizes(campaignId: ID!): [Prize]
    adminRewards(campaignId: ID!, status: String): [Reward]
  }

  type Mutation {
    spinWheel(deviceHash: String!, fingerprint: String, playerId: ID): SpinResult
    sendOtp(phone: String!): OtpResult
    phoneLogin(phone: String!, otp: String!): AuthResult
    claimReward(claimToken: String!, phone: String, otp: String, playerId: ID, optIn: Boolean): ClaimResult
    declineSwap(claimToken: String!, playerId: ID!): Reward
    validateReward(rewardId: ID!, cartItems: [CartItemInput!]!): ValidateResult
    redeemReward(rewardId: ID!, orderId: String!, addressHash: String, paymentMethod: String): Reward
    markOrderDelivered(orderId: String!, mode: String!): Boolean
    csManualUnlock(playerId: ID!, reason: String!): Boolean
    adminUpsertPrize(input: PrizeInput!): Prize
    adminSetCampaign(input: CampaignInput!): Campaign
    adminPause(kill: Boolean!): Campaign
  }
`);
