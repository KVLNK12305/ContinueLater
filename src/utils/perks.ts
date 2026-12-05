import { Perk } from '../types/perks';

export const ALL_PERKS: Perk[] = [
  {
    id: 'perk_quick_capture',
    name: 'Zero-Friction Capture',
    description: 'Instant 1-click snapshot of active learning tabs without leaving your flow.',
    icon: 'BookmarkPlus',
    tierRequired: 'Initiate',
    minLevel: 1,
    minRating: 1000,
    effect: 'Unlocked for all learners to capture tabs immediately',
    category: 'utility'
  },
  {
    id: 'perk_true_black',
    name: 'Obsidian Black Mode',
    description: 'Pure pitch-black OLED dark mode engineered for late-night deep focus and eye comfort.',
    icon: 'Moon',
    tierRequired: 'Initiate',
    minLevel: 1,
    minRating: 1000,
    effect: 'Full #000000 OLED pure black palette available from day one',
    category: 'aesthetic'
  },
  {
    id: 'perk_flow_surge',
    name: 'Flow Surge (1.5x XP Boost)',
    description: 'Earn +50% bonus XP (75 XP instead of 50 XP) whenever recovering an unfinished session.',
    icon: 'Zap',
    tierRequired: 'Bronze',
    minLevel: 3,
    minRating: 1200,
    effect: '+50% XP multiplier on all recovered sessions',
    category: 'boost'
  },
  {
    id: 'perk_precision_hud',
    name: 'Precision Resume HUD',
    description: 'Interactive in-page continuity HUD that remembers exact paragraph scroll and video timestamps.',
    icon: 'Crosshair',
    tierRequired: 'Silver',
    minLevel: 5,
    minRating: 1500,
    effect: 'Smart scroll & timestamp restoration on supported sites',
    category: 'utility'
  },
  {
    id: 'perk_streak_shield',
    name: 'Streak Shield',
    description: 'Passive momentum protection that shields your daily learning streak against single-day breaks.',
    icon: 'Shield',
    tierRequired: 'Gold',
    minLevel: 7,
    minRating: 1800,
    effect: 'Prevents streak resets if you miss a single calendar day',
    category: 'boost'
  },
  {
    id: 'perk_topic_stacks',
    name: 'Knowledge Clustering',
    description: 'Automated topic aggregation grouping cross-platform tabs into intelligent learning stacks.',
    icon: 'Layers',
    tierRequired: 'Platinum',
    minLevel: 10,
    minRating: 2100,
    effect: 'Smart clustering across articles, repositories, and media',
    category: 'utility'
  },
  {
    id: 'perk_vault_sync',
    name: 'Vault Markdown Sync',
    description: 'One-click markdown continuity digests formatted for Obsidian, Notion, and Logseq vaults.',
    icon: 'FileText',
    tierRequired: 'Platinum',
    minLevel: 12,
    minRating: 2300,
    effect: 'Formatted continuity tables with deep-resumption links',
    category: 'utility'
  },
  {
    id: 'perk_grandmaster',
    name: 'Polymath Grandmaster Emblem',
    description: 'The pinnacle of learning continuity. Displays elite diamond badge on your continuity profile.',
    icon: 'Crown',
    tierRequired: 'Diamond',
    minLevel: 15,
    minRating: 2500,
    effect: 'Diamond Tier distinction and prestige profile badge',
    category: 'mastery'
  }
];

export function isPerkUnlocked(perk: Perk, userLevel: number, userRating: number): boolean {
  return userLevel >= perk.minLevel || userRating >= perk.minRating;
}

