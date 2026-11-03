import { Badge } from '../types/stats';

export const ALL_BADGES: Badge[] = [
  {
    id: 'first_step',
    name: 'First Spark',
    description: 'Began your learning continuity journey with your first session',
    icon: 'Zap',
    unlockedAt: null,
    category: 'started',
    targetCount: 1,
    rarity: 'common',
    perkUnlocked: 'Zero-Friction Capture'
  },
  {
    id: 'articles_10',
    name: 'Avid Reader',
    description: 'Finished reading 10 articles or newsletters',
    icon: 'BookOpen',
    unlockedAt: null,
    category: 'articles',
    targetCount: 10,
    rarity: 'common'
  },
  {
    id: 'articles_100',
    name: 'Scholar',
    description: 'Mastered 100 articles or long-form essays',
    icon: 'GraduationCap',
    unlockedAt: null,
    category: 'articles',
    targetCount: 100,
    rarity: 'legendary',
    perkUnlocked: 'Vault Markdown Sync'
  },
  {
    id: 'podcasts_50',
    name: 'Podcast Champion',
    description: 'Completed 50 podcasts or video lectures',
    icon: 'Headphones',
    unlockedAt: null,
    category: 'podcasts',
    targetCount: 50,
    rarity: 'epic',
    perkUnlocked: 'Precision Resume HUD'
  },
  {
    id: 'github_10',
    name: 'Code Explorer',
    description: 'Finished reading 10 GitHub READMEs or code bases',
    icon: 'Code',
    unlockedAt: null,
    category: 'github',
    targetCount: 10,
    rarity: 'rare',
    perkUnlocked: 'Knowledge Clustering'
  },
  {
    id: 'streak_7',
    name: 'Consistent Learner',
    description: 'Maintained a 7-day continuous learning streak',
    icon: 'Flame',
    unlockedAt: null,
    category: 'streak',
    targetCount: 7,
    rarity: 'rare',
    perkUnlocked: 'Streak Shield'
  },
  {
    id: 'streak_30',
    name: 'Unstoppable Flow',
    description: 'Maintained an unbroken 30-day learning streak',
    icon: 'Flame',
    unlockedAt: null,
    category: 'streak',
    targetCount: 30,
    rarity: 'legendary'
  },
  {
    id: 'recovery_5',
    name: 'Resurrection',
    description: 'Resumed and recovered 5 unfinished sessions',
    icon: 'RotateCcw',
    unlockedAt: null,
    category: 'recovery',
    targetCount: 5,
    rarity: 'common'
  },
  {
    id: 'recovery_10',
    name: 'Flow Restorer',
    description: 'Resumed and recovered 10 unfinished learning sessions',
    icon: 'Zap',
    unlockedAt: null,
    category: 'recovery',
    targetCount: 10,
    rarity: 'rare',
    perkUnlocked: 'Flow Surge (1.5x XP Boost)'
  },
  {
    id: 'deep_diver',
    name: 'Deep Diver',
    description: 'Logged 10+ hours (600 mins) of active focused learning',
    icon: 'Compass',
    unlockedAt: null,
    category: 'hours',
    targetCount: 600,
    rarity: 'rare'
  },
  {
    id: 'polymath',
    name: 'Polymath',
    description: 'Completed sessions across articles, video, and code repositories',
    icon: 'Layers',
    unlockedAt: null,
    category: 'polymath',
    targetCount: 3,
    rarity: 'epic'
  },
  {
    id: 'century_club',
    name: 'Century Club',
    description: 'Logged over 100 hours of continuous lifelong learning',
    icon: 'Trophy',
    unlockedAt: null,
    category: 'hours',
    targetCount: 6000,
    rarity: 'legendary',
    perkUnlocked: 'Polymath Grandmaster Emblem'
  }
];
