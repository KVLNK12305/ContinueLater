import { UserStats, INITIAL_STATS } from '../types/stats';
import { ALL_BADGES } from '../utils/badges';
import { getLevelFromXp, calculateRating } from '../utils/levels';

const STATS_KEY = 'continue_later_stats';

export class StatsStore {
  static async get(): Promise<UserStats> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get([STATS_KEY], (res) => {
          const loaded = res[STATS_KEY] ? { ...INITIAL_STATS, ...res[STATS_KEY] } : INITIAL_STATS;
          loaded.level = getLevelFromXp(loaded.xp);
          loaded.rating = loaded.rating || calculateRating(loaded);
          resolve(loaded);
        });
      });
    }
    try {
      const raw = typeof localStorage !== 'undefined' && typeof localStorage?.getItem === 'function'
        ? localStorage.getItem(STATS_KEY)
        : null;
      const loaded = raw ? { ...INITIAL_STATS, ...JSON.parse(raw) } : { ...INITIAL_STATS };
      loaded.level = getLevelFromXp(loaded.xp);
      loaded.rating = loaded.rating || calculateRating(loaded);
      return loaded;
    } catch {
      return { ...INITIAL_STATS };
    }
  }

  static async save(stats: UserStats): Promise<UserStats> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await new Promise<void>((resolve) => {
        chrome.storage.local.set({ [STATS_KEY]: stats }, () => resolve());
      });
    } else if (typeof localStorage !== 'undefined' && typeof localStorage?.setItem === 'function') {
      try {
        localStorage.setItem(STATS_KEY, JSON.stringify(stats));
      } catch {
        // Ignore storage errors in restricted environments
      }
    }
    return stats;
  }

  static async recordActivity(action: 'start' | 'finish' | 'abandon' | 'recover', minutesSpent = 0, topic = ''): Promise<UserStats> {
    const stats = await this.get();
    const today = new Date().toISOString().split('T')[0];
    const currentLevel = getLevelFromXp(stats.xp);
    const currentRating = stats.rating || calculateRating(stats);

    // Streak logic (with Streak Shield perk at Lvl 7+ or 1800+ rating)
    if (stats.lastActiveDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0];
      const hasStreakShield = currentLevel >= 7 || currentRating >= 1800;

      if (stats.lastActiveDate === yesterday) {
        stats.currentStreak += 1;
      } else if (stats.lastActiveDate === twoDaysAgo && hasStreakShield && stats.currentStreak > 0) {
        // Streak Shield preserves streak across a single missed calendar day
        stats.currentStreak = Math.max(1, stats.currentStreak);
      } else {
        stats.currentStreak = 1;
      }
      stats.lastActiveDate = today;
      if (stats.currentStreak > stats.longestStreak) {
        stats.longestStreak = stats.currentStreak;
      }
    }

    if (action === 'start') stats.sessionsStarted += 1;
    if (action === 'finish') {
      stats.sessionsFinished += 1;
      stats.xp += 50;
    }
    if (action === 'abandon') stats.sessionsAbandoned += 1;
    if (action === 'recover') {
      stats.sessionsRecovered += 1;
      // Flow Surge perk (Lvl 3+ or 1200+ rating): 1.5x XP boost (75 vs 50 base)
      const hasFlowSurge = currentLevel >= 3 || currentRating >= 1200;
      stats.xp += hasFlowSurge ? 75 : 50;
    }

    stats.totalLearningMinutes += minutesSpent;
    stats.xp += Math.round(minutesSpent * 2);

    // Standard level & rating progression
    stats.level = getLevelFromXp(stats.xp);
    stats.rating = calculateRating(stats);

    // Topics frequency
    if (topic) {
      const existing = stats.topTopics.find((t) => t.topic.toLowerCase() === topic.toLowerCase());
      if (existing) {
        existing.count += 1;
      } else {
        stats.topTopics.push({ topic, count: 1 });
      }
      stats.topTopics.sort((a, b) => b.count - a.count);
    }

    // Check Badge Unlocks
    const newBadges: string[] = [];
    for (const badge of ALL_BADGES) {
      if (!stats.unlockedBadges.includes(badge.id)) {
        let unlocked = false;
        if (badge.category === 'started' && stats.sessionsStarted >= badge.targetCount) unlocked = true;
        if (badge.category === 'articles' && stats.sessionsFinished >= badge.targetCount) unlocked = true;
        if (badge.category === 'podcasts' && stats.sessionsFinished >= badge.targetCount) unlocked = true;
        if (badge.category === 'github' && stats.sessionsFinished >= badge.targetCount) unlocked = true;
        if (badge.category === 'streak' && stats.currentStreak >= badge.targetCount) unlocked = true;
        if (badge.category === 'recovery' && stats.sessionsRecovered >= badge.targetCount) unlocked = true;
        if (badge.category === 'hours' && stats.totalLearningMinutes >= badge.targetCount) unlocked = true;
        if (badge.category === 'polymath' && stats.sessionsFinished >= 3 && stats.topTopics.length >= 2) unlocked = true;

        if (unlocked) {
          stats.unlockedBadges.push(badge.id);
          newBadges.push(badge.name);
        }
      }
    }

    await this.save(stats);
    return stats;
  }
}
