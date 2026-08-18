export function weightedRandom<T>(entries: { item: T; weight: number }[]): T | null {
  const pool = entries.filter((e) => e.weight > 0);
  if (pool.length === 0) return null;
  const total = pool.reduce((s, e) => s + e.weight, 0);
  let r = Math.random() * total;
  for (const e of pool) {
    r -= e.weight;
    if (r <= 0) return e.item;
  }
  return pool[pool.length - 1].item;
}

export interface OddsCarrier {
  odds: { guest: number; registered: number };
}

export function pickWinner<T extends OddsCarrier>(prizes: T[], identity: 'GUEST' | 'REGISTERED'): { prize: T | null } {
  const oddsKey = identity === 'GUEST' ? 'guest' : 'registered';
  const entries = prizes.map((p) => ({ item: p, weight: p.odds[oddsKey] }));
  const totalWeight = entries.reduce((s, e) => s + e.weight, 0);
  if (totalWeight <= 0) return { prize: null };
  const noPrizeWeight = Math.max(0, 1 - totalWeight);
  const winner = weightedRandom(entries);
  if (!winner) return { prize: null };
  if (noPrizeWeight > 0) {
    const r = Math.random() * (totalWeight + noPrizeWeight);
    if (r >= totalWeight) return { prize: null };
  }
  return { prize: winner };
}
