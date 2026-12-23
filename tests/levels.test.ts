import { describe, it, expect } from 'vitest';
import { getLevelFromXp, calculateRating, getTierInfo, getLevelInfo } from '../src/utils/levels';
import { ALL_BADGES } from '../src/utils/badges';
import { ALL_PERKS, isPerkUnlocked } from '../src/utils/perks';

describe('Standardized Levels & Ratings Engine', () => {
  it('correctly calculates levels from XP using progressive curve', () => {
    expect(getLevelFromXp(0)).toBe(1);
    expect(getLevelFromXp(150)).toBe(1);
    expect(getLevelFromXp(200)).toBe(2);
    expect(getLevelFromXp(499)).toBe(2);
    expect(getLevelFromXp(500)).toBe(3);
    expect(getLevelFromXp(900)).toBe(4);
    expect(getLevelFromXp(1400)).toBe(5);
  });

  it('calculates standardized learning rating based on multi-factor metrics', () => {
    // Fresh user
    const baseRating = calculateRating({});
    expect(baseRating).toBeGreaterThanOrEqual(1000);

    // Experienced learner with streaks and recovered sessions
    const advancedRating = calculateRating({
      currentStreak: 7,
      sessionsFinished: 15,
      sessionsRecovered: 5,
      sessionsStarted: 18,
      totalLearningMinutes: 120
    });

    expect(advancedRating).toBeGreaterThan(1200);
    const tier = getTierInfo(advancedRating);
    expect(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond']).toContain(tier.tierName);
  });

  it('correctly maps rating to appropriate tier and rank titles', () => {
    expect(getTierInfo(1050).tierName).toBe('Initiate');
    expect(getTierInfo(1050).rankTitle).toBe('Curious Explorer');

    expect(getTierInfo(1250).tierName).toBe('Bronze');
    expect(getTierInfo(1250).rankTitle).toBe('Dedicated Scholar');

    expect(getTierInfo(1600).tierName).toBe('Silver');
    expect(getTierInfo(1600).rankTitle).toBe('Knowledge Architect');

    expect(getTierInfo(1950).tierName).toBe('Gold');
    expect(getTierInfo(1950).rankTitle).toBe('Flow Specialist');

    expect(getTierInfo(2200).tierName).toBe('Platinum');
    expect(getTierInfo(2200).rankTitle).toBe('Master Synthesizer');

    expect(getTierInfo(2600).tierName).toBe('Diamond');
    expect(getTierInfo(2600).rankTitle).toBe('Grandmaster Polymath');
  });

  it('provides complete level progress details', () => {
    const info = getLevelInfo(350);
    expect(info.level).toBe(2);
    expect(info.currentLevelXp).toBe(150); // 350 - 200 = 150
    expect(info.xpForNextLevel).toBe(300); // 500 - 200 = 300
    expect(info.progressPercent).toBe(50);
    expect(info.rating).toBeGreaterThanOrEqual(1000);
  });

  it('includes 12 achievements with proper categories and rarities', () => {
    expect(ALL_BADGES.length).toBe(12);

    // Ensure all 6 original badge IDs remain present
    const originalIds = ['articles_10', 'articles_100', 'podcasts_50', 'github_10', 'streak_7', 'recovery_10'];
    originalIds.forEach((id) => {
      const found = ALL_BADGES.find((b) => b.id === id);
      expect(found).toBeDefined();
    });

    // Check new interesting achievements
    const newIds = ['first_step', 'streak_30', 'recovery_5', 'deep_diver', 'polymath', 'century_club'];
    newIds.forEach((id) => {
      const found = ALL_BADGES.find((b) => b.id === id);
      expect(found).toBeDefined();
    });
  });

  it('defines 8 perks with progressive unlock conditions', () => {
    expect(ALL_PERKS.length).toBe(8);

    const firstPerk = ALL_PERKS[0];
    expect(isPerkUnlocked(firstPerk, 1, 1000)).toBe(true);

    const masterPerk = ALL_PERKS.find((p) => p.id === 'perk_grandmaster')!;
    expect(isPerkUnlocked(masterPerk, 1, 1000)).toBe(false);
    expect(isPerkUnlocked(masterPerk, 15, 2500)).toBe(true);
  });

  it('enforces Flow Surge XP multiplier and Streak Shield perk gating in StatsStore', async () => {
    const mem: Record<string, string> = {};
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => mem[k] || null,
        setItem: (k: string, v: string) => { mem[k] = v; },
        removeItem: (k: string) => { delete mem[k]; },
        clear: () => { Object.keys(mem).forEach((k) => delete mem[k]); }
      },
      configurable: true
    });

    const { StatsStore } = await import('../src/storage/stats-store');
    const { INITIAL_STATS } = await import('../src/types/stats');

    // Level 1 recovery earns base 50 XP
    await StatsStore.save({ ...INITIAL_STATS, xp: 0, level: 1, rating: 1000 });
    const lvl1Stats = await StatsStore.recordActivity('recover', 0, 'Video');
    expect(lvl1Stats.xp).toBe(50);

    // Level 3+ (500+ XP) recovery activates Flow Surge (+75 XP)
    await StatsStore.save({ ...INITIAL_STATS, xp: 500, level: 3, rating: 1200 });
    const lvl3Stats = await StatsStore.recordActivity('recover', 0, 'Video');
    expect(lvl3Stats.xp).toBe(575);

    // Level 7+ preserves streak across a 1-calendar-day miss (two days ago)
    const { localDateKey } = await import('../src/storage/stats-store');
    const d = new Date();
    d.setDate(d.getDate() - 2);
    const twoDaysAgo = localDateKey(d);
    await StatsStore.save({
      ...INITIAL_STATS,
      xp: 3000,
      level: 8,
      rating: 1850,
      currentStreak: 5,
      longestStreak: 5,
      lastActiveDate: twoDaysAgo
    });
    const shielded = await StatsStore.recordActivity('finish', 10, 'GitHub');
    expect(shielded.currentStreak).toBe(5);
  });
});

