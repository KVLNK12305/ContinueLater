import { describe, it, expect } from 'vitest';
import { formatClock, resumePointLabel, timeLeftLabel, durationLabel, plural, reminderLabel, sourceLabel } from '../src/utils/format';
import { formatRelativeDate } from '../src/utils/time';

describe('format helpers', () => {
  it('formats clock times', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(683)).toBe('11:23');
    expect(formatClock(3723)).toBe('1:02:03');
  });

  it('labels the resume point in the item’s own units', () => {
    const base = { completionPercent: 34, metadata: {} as any };
    expect(resumePointLabel({ ...base, source: 'youtube', resumePoint: { timestamp: 683 }, metadata: { duration: 1120 } })).toBe('11:23 / 18:40');
    expect(resumePointLabel({ ...base, source: 'youtube', resumePoint: { timestamp: 683 } })).toBe('11:23');
    expect(resumePointLabel({ ...base, source: 'pdf', resumePoint: { pageNumber: 12 }, metadata: { totalPages: 40 } })).toBe('p. 12 / 40');
    expect(resumePointLabel({ ...base, source: 'medium', resumePoint: { scrollPercent: 34 } })).toBe('34%');
  });

  it('formats remaining time and durations', () => {
    expect(timeLeftLabel(0)).toBe('Almost done');
    expect(timeLeftLabel(7)).toBe('7 min left');
    expect(timeLeftLabel(60)).toBe('1 h left');
    expect(timeLeftLabel(95)).toBe('1 h 35 min left');
    expect(durationLabel(47)).toBe('47 min');
    expect(durationLabel(125)).toBe('2 h 5 min');
  });

  it('pluralizes', () => {
    expect(plural(1, 'session')).toBe('1 session');
    expect(plural(3, 'session')).toBe('3 sessions');
    expect(plural(2, 'day')).toBe('2 days');
  });

  it('names sources', () => {
    expect(sourceLabel('youtube')).toBe('YouTube');
    expect(sourceLabel('generic')).toBe('Web');
  });

  it('labels reminder times relative to now', () => {
    const now = new Date(2026, 11, 23, 16, 0); // Wed
    expect(reminderLabel(new Date(2026, 11, 23, 19, 0).getTime(), now)).toMatch(/^Today, /);
    expect(reminderLabel(new Date(2026, 11, 24, 9, 0).getTime(), now)).toMatch(/^Tomorrow, /);
    expect(reminderLabel(new Date(2026, 11, 26, 10, 0).getTime(), now)).not.toMatch(/^(Today|Tomorrow)/);
  });

  it('groups dates by calendar day, not by "last week" buckets', () => {
    const now = new Date(2026, 11, 23, 9, 0);
    expect(formatRelativeDate(new Date(2026, 11, 23, 1, 0).getTime(), now)).toBe('Today');
    expect(formatRelativeDate(new Date(2026, 11, 22, 23, 0).getTime(), now)).toBe('Yesterday');
    const weekday = new Date(2026, 11, 19).toLocaleDateString(undefined, { weekday: 'long' });
    expect(formatRelativeDate(new Date(2026, 11, 19).getTime(), now)).toBe(weekday);
    expect(formatRelativeDate(new Date(2026, 11, 3).getTime(), now)).toBe('Earlier this month');
    expect(formatRelativeDate(new Date(2026, 9, 3).getTime(), now)).toBe(new Date(2026, 9, 3).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  });
});
