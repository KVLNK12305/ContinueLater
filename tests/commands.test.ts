import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createCommandHandler, sanitizeImportedItem } from '../src/background/commands';
import { TabTracker } from '../src/background/tab-tracker';
import { LearningStore } from '../src/storage/learning-store';
import { StatsStore } from '../src/storage/stats-store';
import { LearningObject } from '../src/types/learning-object';
import { safeUrlId } from '../src/utils/resume';

const store: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => (key in store ? store[key] : null),
  setItem: (key: string, value: string) => { store[key] = value; },
  removeItem: (key: string) => { delete store[key]; },
  clear: () => { for (const key of Object.keys(store)) delete store[key]; },
  key: (index: number) => Object.keys(store)[index] || null,
  get length() { return Object.keys(store).length; }
};
Object.defineProperty(globalThis, 'localStorage', { value: mockLocalStorage, writable: true });

const URL_A = 'https://dev.to/someone/raft-explained';

const item: LearningObject = {
  id: safeUrlId(URL_A),
  type: 'articles',
  title: 'Raft explained',
  subtitle: 'By someone',
  url: URL_A,
  thumbnail: '',
  resumePoint: { scrollPercent: 40 },
  completionPercent: 40,
  estimatedRemainingMinutes: 180,
  firstSeen: 1_000,
  lastSeen: 2_000,
  source: 'devto',
  tags: ['Dev.to'],
  favicon: '',
  readingProgress: 40,
  watchProgress: 0,
  status: 'unfinished',
  metadata: {},
  schemaVersion: 2
};

function progress(sessionId: string, active: number, percent: number) {
  return {
    sessionId,
    timeSpent: active,
    data: { ...item, resumePoint: { scrollPercent: percent }, completionPercent: percent }
  };
}

function setup() {
  const tracker = new TabTracker();
  const openTab = vi.fn();
  const run = createCommandHandler(tracker, { openTab });
  return { tracker, openTab, run };
}

describe('commands', () => {
  beforeEach(async () => {
    mockLocalStorage.clear();
    await LearningStore.replaceAll([{ ...item }]);
  });

  it('RESUME opens the resume URL and marks the item in progress, but pays no XP by itself', async () => {
    const { run, openTab } = setup();
    for (let i = 0; i < 5; i++) expect((await run({ type: 'RESUME_ITEM', id: item.id })).ok).toBe(true);
    expect(openTab).toHaveBeenCalledWith(`${URL_A}#cl-resume=40`);
    expect((await LearningStore.getById(item.id))?.status).toBe('active');
    const stats = await StatsStore.get();
    expect(stats.sessionsRecovered).toBe(0);
    expect(stats.xp).toBe(0);
  });

  it('pays recovery once the user spends real time on the resumed item, once per day', async () => {
    const { run, tracker } = setup();
    await run({ type: 'RESUME_ITEM', id: item.id });

    await tracker.handleProgressUpdate(1, progress('s1', 10, 45), false);
    expect((await StatsStore.get()).sessionsRecovered).toBe(0); // 10s isn't a recovery

    await tracker.handleProgressUpdate(1, progress('s1', 35, 50), false);
    expect((await StatsStore.get()).sessionsRecovered).toBe(1);
    expect((await LearningStore.getById(item.id))?.status).toBe('active');

    // Close, resume again the same day, read again: no second reward
    await tracker.handleTabRemoved(1);
    expect((await LearningStore.getById(item.id))?.status).toBe('unfinished');
    await run({ type: 'RESUME_ITEM', id: item.id });
    await tracker.handleProgressUpdate(2, progress('s2', 60, 60), false);
    expect((await StatsStore.get()).sessionsRecovered).toBe(1);
  });

  it('COMPLETE counts one finish with no invented minutes, however often it is pressed', async () => {
    const { run } = setup();
    await run({ type: 'COMPLETE_ITEM', id: item.id });
    await run({ type: 'COMPLETE_ITEM', id: item.id });
    const stats = await StatsStore.get();
    expect(stats.sessionsFinished).toBe(1);
    expect(stats.totalLearningMinutes).toBe(0); // was +180 (the remaining-time estimate)
    expect(stats.xp).toBe(50);
    expect(stats.finishedByCategory?.articles).toBe(1);
  });

  it('runs in the same queue as progress reports, so a completion is never overwritten', async () => {
    const { run, tracker } = setup();
    await Promise.all([
      tracker.handleProgressUpdate(1, progress('s1', 30, 50), false),
      run({ type: 'COMPLETE_ITEM', id: item.id }),
      tracker.handleProgressUpdate(1, progress('s1', 40, 55), false)
    ]);
    expect((await LearningStore.getById(item.id))?.status).toBe('completed');
  });

  it('SCHEDULE rejects missing and past times and accepts future ones', async () => {
    const { run } = setup();
    expect(await run({ type: 'SCHEDULE_REMINDER', id: item.id, option: 'custom' })).toMatchObject({ ok: false });
    expect(
      await run({ type: 'SCHEDULE_REMINDER', id: item.id, option: 'custom', customTime: Date.now() - 60_000 })
    ).toMatchObject({ ok: false });
    expect((await LearningStore.getById(item.id))?.status).toBe('unfinished');

    const when = Date.now() + 3_600_000;
    const res = await run({ type: 'SCHEDULE_REMINDER', id: item.id, option: 'custom', customTime: when });
    expect(res).toMatchObject({ ok: true, scheduledTime: when });
    const saved = await LearningStore.getById(item.id);
    expect(saved?.status).toBe('snoozed');
    expect(saved?.scheduledTime).toBe(when);
  });

  it('DELETE and CLEAR remove items; unknown commands fail safely', async () => {
    const { run } = setup();
    await run({ type: 'DELETE_ITEM', id: item.id });
    expect(await LearningStore.getAll()).toHaveLength(0);
    await LearningStore.replaceAll([{ ...item }]);
    await run({ type: 'CLEAR_ALL_ITEMS' });
    expect(await LearningStore.getAll()).toHaveLength(0);
    expect(await run({ type: 'NOPE' } as any)).toMatchObject({ ok: false });
    expect(await run({ type: 'RESUME_ITEM', id: 'missing' })).toMatchObject({ ok: false });
  });

  it('IMPORT validates entries and never lets an older backup overwrite newer progress', async () => {
    const { run } = setup();
    await LearningStore.replaceAll([{ ...item, lastSeen: 5_000, completionPercent: 80 }]);
    const res = await run({
      type: 'IMPORT_ITEMS',
      items: [
        { ...item, url: `${URL_A}?utm_source=x`, lastSeen: 3_000, completionPercent: 10 }, // older copy
        { title: 'Evil', url: 'javascript:alert(1)' },
        { title: '', url: 'https://example.com/x' },
        'not an object',
        { title: 'New one', url: 'https://example.com/new', completionPercent: 500, status: 'hacked', lastSeen: 4_000 }
      ]
    });
    expect(res).toMatchObject({ ok: true, imported: 2, skipped: 3 });

    const all = await LearningStore.getAll();
    expect(all).toHaveLength(2);
    expect(all.find((i) => i.url === URL_A)?.completionPercent).toBe(80);
    const added = all.find((i) => i.url === 'https://example.com/new')!;
    expect(added.completionPercent).toBe(100);
    expect(added.status).toBe('unfinished');

    expect(await run({ type: 'IMPORT_ITEMS', items: { not: 'a list' } })).toMatchObject({ ok: false });
  });

  it('DISMISS keeps the item out of the queue, even when progress keeps arriving; REQUEUE brings it back', async () => {
    const { run, tracker } = setup();
    await run({ type: 'DISMISS_ITEM', id: item.id });
    expect((await LearningStore.getById(item.id))?.status).toBe('dismissed');

    await tracker.handleProgressUpdate(1, progress('s1', 10, 55), false);
    const after = await LearningStore.getById(item.id);
    expect(after?.status).toBe('dismissed');
    expect(after?.completionPercent).toBe(55);

    await run({ type: 'REQUEUE_ITEM', id: item.id });
    expect((await LearningStore.getById(item.id))?.status).toBe('unfinished');
    expect(await run({ type: 'DISMISS_ITEM', id: 'missing' })).toMatchObject({ ok: false });
  });

  it('RESTORE undoes a delete with the same id, progress and pending reminder', async () => {
    const { run } = setup();
    const snapshot = { ...item, status: 'snoozed' as const, scheduledTime: Date.now() + 3_600_000, lastRecoveredAt: 42 };
    await LearningStore.replaceAll([snapshot]);
    await run({ type: 'DELETE_ITEM', id: item.id });
    expect(await LearningStore.getAll()).toHaveLength(0);

    expect(await run({ type: 'RESTORE_ITEM', item: snapshot })).toMatchObject({ ok: true });
    const all = await LearningStore.getAll();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      id: item.id,
      completionPercent: 40,
      status: 'snoozed',
      scheduledTime: snapshot.scheduledTime,
      lastRecoveredAt: 42
    });

    // Restoring twice never duplicates; junk is refused.
    await run({ type: 'RESTORE_ITEM', item: snapshot });
    expect(await LearningStore.getAll()).toHaveLength(1);
    expect(await run({ type: 'RESTORE_ITEM', item: { url: 'javascript:1' } })).toMatchObject({ ok: false });
  });
});

describe('sanitizeImportedItem', () => {
  it('drops unsafe URLs, images and stale reminders', () => {
    expect(sanitizeImportedItem({ title: 'x', url: 'data:text/html,hi' })).toBeNull();
    expect(sanitizeImportedItem({ title: 'x', url: 'chrome-extension://abc/page.html' })).toBeNull();

    const s = sanitizeImportedItem({
      title: 'Ok',
      url: 'https://example.com/a#frag',
      thumbnail: 'javascript:alert(1)',
      favicon: 'https://example.com/favicon.ico',
      status: 'snoozed',
      scheduledTime: 1, // in the past
      tags: ['a', 3, { x: 1 }],
      metadata: { author: 'Ann', evil: '<script>' }
    })!;
    expect(s.url).toBe('https://example.com/a');
    expect(s.thumbnail).toBe('');
    expect(s.favicon).toBe('https://example.com/favicon.ico');
    expect(s.status).toBe('unfinished');
    expect(s.scheduledTime).toBeUndefined();
    expect(s.tags).toEqual(['a']);
    expect(s.metadata).toEqual({ author: 'Ann' });
  });
});
