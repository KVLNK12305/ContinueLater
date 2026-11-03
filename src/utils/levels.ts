import { UserStats } from '../types/stats';

export interface LevelInfo {
  level: number;
  currentLevelXp: number;
  xpForNextLevel: number;
  progressPercent: number;
  rating: number;
  tierName: string;
  rankTitle: string;
  tierColor: string;
  nextTierRating: number;
}

/**
 * Cumulative XP needed to reach a given level:
 * Level 1: 0 XP
 * Level 2: 200 XP
 * Level 3: 500 XP (+300)
 * Level 4: 900 XP (+400)
 * Level 5: 1400 XP (+500)
 * Level N: Level N-1 + 100 * N
 */
export function getCumulativeXpForLevel(level: number): number {
  if (level <= 1) return 0;
  let total = 0;
  for (let l = 2; l <= level; l++) {
    total += 100 * l;
  }
  return total;
}

/**
 * Calculates level from total XP.
 */
export function getLevelFromXp(xp: number): number {
  if (xp <= 0) return 1;
  let level = 1;
  while (getCumulativeXpForLevel(level + 1) <= xp) {
    level++;
  }
  return level;
}

/**
 * Improvised standardized rating calculation (Elo-style baseline 1000)
 * Based on consistency, streaks, recovered sessions, finished sessions, and focus time.
 */
export function calculateRating(stats: Partial<UserStats> = {}): number {
  const streak = stats.currentStreak || 0;
  const finished = stats.sessionsFinished || 0;
  const recovered = stats.sessionsRecovered || 0;
  const started = stats.sessionsStarted || 0;
  const totalMins = stats.totalLearningMinutes || 0;

  const consistency = started > 0 ? (finished / started) * 100 : 100;
  const consistencyBonus = consistency >= 80 ? 50 : consistency >= 60 ? 25 : 0;
  const timeBonus = Math.min(300, Math.round(totalMins * 0.5));

  const rating = 1000 + (streak * 25) + (finished * 20) + (recovered * 30) + timeBonus + consistencyBonus;
  return Math.max(1000, rating);
}

export function getTierInfo(rating: number): {
  tierName: string;
  rankTitle: string;
  tierColor: string;
  nextTierRating: number;
} {
  if (rating >= 2500) {
    return {
      tierName: 'Diamond',
      rankTitle: 'Grandmaster Polymath',
      tierColor: '#70A1FF',
      nextTierRating: 3000
    };
  }
  if (rating >= 2100) {
    return {
      tierName: 'Platinum',
      rankTitle: 'Master Synthesizer',
      tierColor: '#55EFC4',
      nextTierRating: 2500
    };
  }
  if (rating >= 1800) {
    return {
      tierName: 'Gold',
      rankTitle: 'Flow Specialist',
      tierColor: '#FBC531',
      nextTierRating: 2100
    };
  }
  if (rating >= 1500) {
    return {
      tierName: 'Silver',
      rankTitle: 'Knowledge Architect',
      tierColor: '#81ECEC',
      nextTierRating: 1800
    };
  }
  if (rating >= 1200) {
    return {
      tierName: 'Bronze',
      rankTitle: 'Dedicated Scholar',
      tierColor: '#E17055',
      nextTierRating: 1500
    };
  }
  return {
    tierName: 'Initiate',
    rankTitle: 'Curious Explorer',
    tierColor: '#A4B0BE',
    nextTierRating: 1200
  };
}

export function getLevelInfo(xp: number, stats?: Partial<UserStats>): LevelInfo {
  const level = getLevelFromXp(xp);
  const currentLevelBaseXp = getCumulativeXpForLevel(level);
  const nextLevelBaseXp = getCumulativeXpForLevel(level + 1);

  const xpInCurrentLevel = Math.max(0, xp - currentLevelBaseXp);
  const xpSpanForLevel = nextLevelBaseXp - currentLevelBaseXp;
  const progressPercent = Math.min(100, Math.max(0, Math.round((xpInCurrentLevel / xpSpanForLevel) * 100)));

  const rating = stats?.rating || calculateRating(stats || { xp });
  const tier = getTierInfo(rating);

  return {
    level,
    currentLevelXp: xpInCurrentLevel,
    xpForNextLevel: xpSpanForLevel,
    progressPercent,
    rating,
    tierName: tier.tierName,
    rankTitle: tier.rankTitle,
    tierColor: tier.tierColor,
    nextTierRating: tier.nextTierRating
  };
}

