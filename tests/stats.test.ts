import { describe, it, expect } from 'vitest';
import { applyActivity, applyActiveTime, normalizeStats, localDateKey, finishCategory } from '../src/storage/stats-store';
import { INITIAL_STATS } from '../src/types/stats';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0);

describe('stats', () => {
  it('never mutates INITIAL_STATS or hands out its arrays', () => {
    const a = normalizeStats(null);
    a.topTopics.push({ topic: 'x', count: 1 });
    a.unlockedBadges.push('y');
    applyActivity(normalizeStats(null), 'finish', 'Topic', { category: 'video' });
    expect(INITIAL_STATS.topTopics).toEqual([]);
    expect(INITIAL_STATS.unlockedBadges).toEqual([]);
    expect(normalizeStats(null).topTopics).toEqual([]);
  });

  it('rolls streaks over at local midnight', () => {
    // 23:30 and 00:30 local are different days even where both are the same UTC date.
    const late = new Date(2026, 5, 1, 23, 30);
    const early = new Date(2026, 5, 2, 0, 30);
    let s = applyActivity(normalizeStats(null, late), 'start', '', {}, late);
    expect(s.lastActiveDate).toBe(localDateKey(late));
    s = applyActivity(s, 'start', '', {}, early);
    expect(s.currentStreak).toBe(2);
    expect(s.lastActiveDate).toBe('2026-06-02');
  });

  it('shows a lapsed streak as 0 and restarts it at 1', () => {
    let s = applyActivity(normalizeStats(null, at(2026, 6, 1)), 'start', '', {}, at(2026, 6, 1));
    s = applyActivity(s, 'start', '', {}, at(2026, 6, 2));
    expect(normalizeStats(s, at(2026, 6, 3)).currentStreak).toBe(2);
    expect(normalizeStats(s, at(2026, 6, 5)).currentStreak).toBe(0);
    s = applyActivity(s, 'start', '', {}, at(2026, 6, 5));
    expect(s.currentStreak).toBe(1);
    expect(s.longestStreak).toBe(2);
  });

  it('does not count closing a tab as a day of learning', () => {
    const s = applyActivity(normalizeStats(null, at(2026, 6, 1)), 'abandon', 'x', {}, at(2026, 6, 1));
    expect(s.currentStreak).toBe(0);
    expect(s.topTopics).toEqual([]);
  });

  it('turns measured seconds into minutes and XP without rounding up partial minutes', () => {
    let s = applyActiveTime(normalizeStats(null), 50);
    expect(s.totalLearningMinutes).toBe(0);
    expect(s.xp).toBe(0);
    s = applyActiveTime(s, 20); // 70s total
    expect(s.totalLearningMinutes).toBe(1);
    expect(s.xp).toBe(2);
    s = applyActiveTime(s, 3600);
    expect(s.totalLearningMinutes).toBe(61);
    expect(s.xp).toBe(122);
  });

  it('carries over minutes from stats saved before seconds were tracked', () => {
    const s = normalizeStats({ ...INITIAL_STATS, totalLearningMinutes: 90 });
    expect(s.totalLearningSeconds).toBe(5400);
    expect(applyActiveTime(s, 60).totalLearningMinutes).toBe(91);
  });

  it('unlocks per-kind badges from per-kind finishes, and Polymath needs all three kinds', () => {
    let s = normalizeStats(null);
    for (let i = 0; i < 10; i++) s = applyActivity(s, 'finish', '', { category: 'video' });
    expect(s.unlockedBadges).not.toContain('articles_10'); // was unlocked by any 10 finishes
    expect(s.unlockedBadges).not.toContain('github_10');
    expect(s.unlockedBadges).not.toContain('polymath');

    s = applyActivity(s, 'finish', '', { category: 'articles' });
    s = applyActivity(s, 'finish', '', { category: 'code' });
    expect(s.unlockedBadges).toContain('polymath');
  });

  it('maps content to finish categories', () => {
    expect(finishCategory('watching', 'youtube')).toBe('video');
    expect(finishCategory('github', 'github')).toBe('code');
    expect(finishCategory('reading', 'generic')).toBe('articles');
    expect(finishCategory('pdf', 'pdf')).toBe('articles');
  });
});
