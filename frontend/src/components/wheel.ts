import { useMemo } from 'react';
import type { Prize, PrizeType } from '../api/types';

export const SEGMENT_COLORS = [
  ['#3b4a6e', '#2b3a5c'],
  ['#f5a623', '#d97e0e'],
  ['#2f4a6b', '#203a58'],
  ['#38bdf8', '#1488c9'],
  ['#4a3b6e', '#352a56'],
  ['#ffd977', '#e8a92e'],
  ['#1f3f5c', '#16304a'],
  ['#9333ea', '#6d1fc4'],
].map(([a, b]) => `linear-gradient(180deg, ${a}, ${b})`);

export function prizeIcon(type: PrizeType): string {
  switch (type) {
    case 'POINTS': return '💰';
    case 'FIXED_DISCOUNT': return '🏷️';
    case 'PERCENT_DISCOUNT': return '🎟️';
    case 'FREE_DELIVERY': return '🚚';
    case 'GIFT': return '🎁';
    default: return '🎰';
  }
}

export function prizeLabel(prize: Pick<Prize, 'name' | 'value' | 'type'>): string {
  switch (prize.type) {
    case 'POINTS': return `${prize.value} pts`;
    case 'FIXED_DISCOUNT': return `${prize.value}৳ off`;
    case 'PERCENT_DISCOUNT': return `${prize.value}% off`;
    case 'FREE_DELIVERY': return 'Free Delivery';
    case 'GIFT': return prize.name;
    default: return prize.name;
  }
}

export function snapshotLabel(s: { type: PrizeType; value: number; points: number }): string {
  switch (s.type) {
    case 'POINTS': return `${s.points} pts`;
    case 'FIXED_DISCOUNT': return `${s.value}৳ off`;
    case 'PERCENT_DISCOUNT': return `${s.value}% off`;
    case 'FREE_DELIVERY': return 'Free Delivery';
    case 'GIFT': return 'Mystery Gift';
    default: return s.type.replaceAll('_', ' ');
  }
}

export interface WheelSegment {
  prize?: Prize;
  label: string;
  short: string;
  color: string;
}

export function useWheelSegments(prizes: Prize[], identity: 'GUEST' | 'REGISTERED'): WheelSegment[] {
  return useMemo(() => {
    const oddsKey = identity === 'GUEST' ? 'guest' : 'registered';
    const eligible = prizes.filter((p) => p.active && p.odds[oddsKey] > 0);
    const segs: WheelSegment[] = eligible.map((p, i) => ({
      prize: p,
      label: prizeLabel(p),
      short: prizeIcon(p.type),
      color: SEGMENT_COLORS[i % SEGMENT_COLORS.length],
    }));
    if (segs.length === 0) {
      return [{ label: 'No prizes', short: '🎰', color: SEGMENT_COLORS[0] }];
    }
    return segs;
  }, [prizes, identity]);
}