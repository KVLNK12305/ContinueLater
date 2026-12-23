import { UserStats, INITIAL_STATS, FinishCategory } from '../types/stats';
import { LearningType, SourceType } from '../types/enums';
import { ALL_BADGES } from '../utils/badges';
import { getLevelFromXp, calculateRating } from '../utils/levels';

const STATS_KEY = 'continue_later_stats';

export type ActivityAction = 'start' | 'finish' | 'abandon' | 'recover';

export interface ActivityOptions {
  /** Kind of content finished, for per-kind badges. */
  category?: FinishCategory;
}

const XP_FINISH = 50;
const XP_RECOVER = 50;
const XP_RECOVER_FLOW_SURGE = 75;
const XP_PER_MINUTE = 2;

export function finishCategory(type: LearningType | undefined, source: SourceType | undefined): FinishCategory {
  if (type === 'watching' || source === 'youtube') return 'video';
  if (type === 'github' || type === 'coding' || source === 'github') return 'code';
  return 'articles';
}

/** Calendar day in the user's own time zone (streaks roll over at local midnight, not UTC). */
export function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysBefore(now: Date, n: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return localDateKey(d);
}

function hasStreakShield(s: UserStats): boolean {
  return getLevelFromXp(s.xp) >= 7 || calculateRating(s) >= 1800;
}

function hasFlowSurge(s: UserStats): boolean {
  return getLevelFromXp(s.xp) >= 3 || calculateRating(s) >= 1200;
}

/** A deep copy with every field present. Never hands out INITIAL_STATS or its arrays. */
export function normalizeStats(raw?: Partial<UserStats> | null, now = new Date()): UserStats {
  const r = raw || {};
  const s: UserStats = {
    ...INITIAL_STATS,
    ...r,
    topTopics: (r.topTopics || []).map((t) => ({ ...t })),
    unlockedBadges: [...(r.unlockedBadges || [])],
    finishedByCategory: { articles: 0, video: 0, code: 0, ...(r.finishedByCategory || {}) }
  };
  s.totalLearningSeconds = r.totalLearningSeconds ?? (r.totalLearningMinutes || 0) * 60;
  s.totalLearningMinutes = Math.floor(s.totalLearningSeconds / 60);

  // A streak that has lapsed shows as 0 until the next activity starts a new one.
  if (s.currentStreak > 0 && s.lastActiveDate) {
    const alive = [localDateKey(now), daysBefore(now, 1)];
    if (hasStreakShield(s)) alive.push(daysBefore(now, 2));
    if (!alive.includes(s.lastActiveDate)) s.currentStreak = 0;
  }

  s.level = getLevelFromXp(s.xp);
  s.rating = calculateRating(s);
  return s;
}

function touchStreak(s: UserStats, now: Date): void {
  const today = localDateKey(now);
  if (s.lastActiveDate === today) return;
  if (s.lastActiveDate === daysBefore(now, 1) && s.currentStreak > 0) {
    s.currentStreak += 1;
  } else if (s.lastActiveDate === daysBefore(now, 2) && s.currentStreak > 0 && hasStreakShield(s)) {
    // Streak Shield: a single missed day keeps the streak (not extended for the missed day).
  } else {
    s.currentStreak = 1;
  }
  s.lastActiveDate = today;
  s.longestStreak = Math.max(s.longestStreak, s.currentStreak);
}

function addSeconds(s: UserStats, seconds: number): void {
  if (!(seconds > 0)) return;
  const beforeMinutes = Math.floor((s.totalLearningSeconds || 0) / 60);
  s.totalLearningSeconds = (s.totalLearningSeconds || 0) + Math.floor(seconds);
  s.totalLearningMinutes = Math.floor(s.totalLearningSeconds / 60);
  s.xp += (s.totalLearningMinutes - beforeMinutes) * XP_PER_MINUTE;
}

function unlockBadges(s: UserStats): void {
  const byCat = s.finishedByCategory!;
  const progress: Record<string, number> = {
    started: s.sessionsStarted,
    articles: byCat.articles,
    podcasts: byCat.video,
    github: byCat.code,
    streak: s.currentStreak,
    recovery: s.sessionsRecovered,
    hours: s.totalLearningMinutes,
    // One finish of each kind: articles, video and code.
    polymath: (byCat.articles > 0 ? 1 : 0) + (byCat.video > 0 ? 1 : 0) + (byCat.code > 0 ? 1 : 0)
  };
  for (const badge of ALL_BADGES) {
    if (!s.unlockedBadges.includes(badge.id) && (progress[badge.category] || 0) >= badge.targetCount) {
      s.unlockedBadges.push(badge.id);
    }
  }
}

function finalize(s: UserStats): UserStats {
  unlockBadges(s);
  s.level = getLevelFromXp(s.xp);
  s.rating = calculateRating(s);
  return s;
}

/** Pure: the stats after one activity. Perks are judged on the stats before the activity. */
export function applyActivity(
  prev: UserStats,
  action: ActivityAction,
  topic = '',
  options: ActivityOptions = {},
  now = new Date(),
  legacyMinutes = 0
): UserStats {
  const s = normalizeStats(prev, now);
  const flowSurge = hasFlowSurge(s);

  if (action !== 'abandon') touchStreak(s, now);

  if (action === 'start') s.sessionsStarted += 1;
  if (action === 'abandon') s.sessionsAbandoned += 1;
  if (action === 'finish') {
    s.sessionsFinished += 1;
    s.xp += XP_FINISH;
    const cat = options.category || 'articles';
    s.finishedByCategory![cat] += 1;
  }
  if (action === 'recover') {
    s.sessionsRecovered += 1;
    s.xp += flowSurge ? XP_RECOVER_FLOW_SURGE : XP_RECOVER;
  }
  addSeconds(s, legacyMinutes * 60);

  if (topic && action !== 'abandon') {
    const existing = s.topTopics.find((t) => t.topic.toLowerCase() === topic.toLowerCase());
    if (existing) existing.count += 1;
    else s.topTopics.push({ topic, count: 1 });
    s.topTopics.sort((a, b) => b.count - a.count);
  }

  return finalize(s);
}

/** Pure: the stats after measured active learning time. */
export function applyActiveTime(prev: UserStats, seconds: number, now = new Date()): UserStats {
  const s = normalizeStats(prev, now);
  if (seconds > 0) {
    touchStreak(s, now);
    addSeconds(s, seconds);
  }
  return finalize(s);
}

let writeQueue: Promise<unknown> = Promise.resolve();
function serialized<T>(op: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(op, op);
  writeQueue = next.catch(() => {});
  return next;
}

async function readRaw(): Promise<Partial<UserStats> | null> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    return new Promise((resolve) => {
      chrome.storage.local.get([STATS_KEY], (res) => resolve(res?.[STATS_KEY] || null));
    });
  }
  try {
    const raw = typeof localStorage !== 'undefined' && typeof localStorage?.getItem === 'function'
      ? localStorage.getItem(STATS_KEY)
      : null;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function writeRaw(stats: UserStats): Promise<void> {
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
}

export class StatsStore {
  static readonly KEY = STATS_KEY;

  static async get(): Promise<UserStats> {
    return normalizeStats(await readRaw());
  }

  static async save(stats: UserStats): Promise<UserStats> {
    return serialized(async () => {
      await writeRaw(stats);
      return stats;
    });
  }

  /**
   * `minutesSpent` is kept for callers that still pass a duration; prefer
   * `addActiveTime` with measured seconds.
   */
  static async recordActivity(
    action: ActivityAction,
    minutesSpent = 0,
    topic = '',
    options: ActivityOptions = {}
  ): Promise<UserStats> {
    return serialized(async () => {
      const next = applyActivity(normalizeStats(await readRaw()), action, topic, options, new Date(), minutesSpent);
      await writeRaw(next);
      return next;
    });
  }

  static async addActiveTime(seconds: number): Promise<UserStats> {
    return serialized(async () => {
      const current = normalizeStats(await readRaw());
      if (!(seconds > 0)) return current;
      const next = applyActiveTime(current, seconds);
      await writeRaw(next);
      return next;
    });
  }
}
