export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlockedAt: number | null;
  category: 'articles' | 'podcasts' | 'github' | 'streak' | 'recovery' | 'hours' | 'polymath' | 'started';
  targetCount: number;
  rarity?: 'common' | 'rare' | 'epic' | 'legendary';
  perkUnlocked?: string;
}

export interface UserStats {
  sessionsStarted: number;
  sessionsFinished: number;
  sessionsAbandoned: number;
  sessionsRecovered: number;
  totalLearningMinutes: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string; // YYYY-MM-DD
  xp: number;
  level: number;
  rating?: number; // Learning Continuity Rating (Elo-style 1000+)
  topTopics: { topic: string; count: number }[];
  unlockedBadges: string[]; // Badge IDs
  /** Measured active time; totalLearningMinutes is derived from it. */
  totalLearningSeconds?: number;
  /** Finished sessions per kind, for the per-kind badges. */
  finishedByCategory?: Record<FinishCategory, number>;
}

export type FinishCategory = 'articles' | 'video' | 'code';

export const INITIAL_STATS: UserStats = {
  sessionsStarted: 0,
  sessionsFinished: 0,
  sessionsAbandoned: 0,
  sessionsRecovered: 0,
  totalLearningMinutes: 0,
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDate: '',
  xp: 0,
  level: 1,
  rating: 1000,
  topTopics: [],
  unlockedBadges: []
};
