import { describe, it, expect, beforeEach } from 'vitest';
import { TabTracker, activeSecondsDelta, nextStatus } from '../src/background/tab-tracker';
import { LearningStore } from '../src/storage/learning-store';
import { StatsStore } from '../src/storage/stats-store';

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

const URL_A = 'https://www.youtube.com/watch?v=AAAAAAAAAAA';

function update(opts: { sessionId?: string; active: number; percent: number; url?: string; time?: number }) {
  return {
    type: 'LEARNING_PROGRESS_UPDATE',
    sessionId: opts.sessionId ?? 's1',
    timeSpent: opts.active,
    data: {
      title: 'Video A',
      subtitle: 'Channel A',
      url: opts.url ?? URL_A,
      thumbnail: '',
      type: 'watching',
      source: 'youtube',
      favicon: '',
      tags: ['Video'],
      resumePoint: { timestamp: opts.time ?? 60 },
      completionPercent: opts.percent,
      estimatedRemainingMinutes: 5,
      metadata: {}
    }
  };
}

describe('activeSecondsDelta', () => {
  it('credits only new seconds within a session and restarts for a new session or URL', () => {
    expect(activeSecondsDelta(undefined, 's1', URL_A, 20)).toBe(20);
    const prev = { sessionId: 's1', creditedActiveSeconds: 20, url: URL_A };
    expect(activeSecondsDelta(prev, 's1', URL_A, 50)).toBe(30);
    expect(activeSecondsDelta(prev, 's1', URL_A, 10)).toBe(0); // never negative
    expect(activeSecondsDelta(prev, 's2', URL_A, 10)).toBe(10);
    expect(activeSecondsDelta(prev, 's1', 'https://x.dev/other', 10)).toBe(10);
  });
});

describe('nextStatus', () => {
  it('makes finishing permanent and keeps reminders and dismissals', () => {
    expect(nextStatus(undefined, false)).toBe('unfinished');
    expect(nextStatus('unfinished', true)).toBe('completed');
    expect(nextStatus('completed', false)).toBe('completed');
    expect(nextStatus('archived', false)).toBe('archived');
    expect(nextStatus('snoozed', false)).toBe('snoozed');
    expect(nextStatus('snoozed', true)).toBe('completed');
    expect(nextStatus('dismissed', false)).toBe('dismissed');
    expect(nextStatus('active', false)).toBe('active');
    expect(nextStatus('active', true)).toBe('completed');
  });
});

describe('TabTracker', () => {
  beforeEach(() => mockLocalStorage.clear());

  it('ignores a tab that was never actively viewed', async () => {
    const tracker = new TabTracker();
    // Opened in the background, closed an hour later: zero active seconds, zero progress.
    await tracker.handleProgressUpdate(7, update({ active: 0, percent: 0 }), true);
    expect(await LearningStore.getAll()).toHaveLength(0);
  });

  it('accumulates active seconds across reports and sessions without double counting', async () => {
    const tracker = new TabTracker();
    await tracker.handleProgressUpdate(1, update({ active: 20, percent: 10 }), false);
    await tracker.handleProgressUpdate(1, update({ active: 50, percent: 20 }), false);
    expect((await LearningStore.getByUrl(URL_A))?.activeSeconds).toBe(50);

    // Same video later in a new session (new tab or reload)
    await tracker.handleProgressUpdate(2, update({ sessionId: 's2', active: 10, percent: 25 }), false);
    expect((await LearningStore.getByUrl(URL_A))?.activeSeconds).toBe(60);
  });

  it('serializes concurrent reports from one session', async () => {
    const tracker = new TabTracker();
    await Promise.all([
      tracker.handleProgressUpdate(1, update({ active: 30, percent: 10 }), false),
      tracker.handleProgressUpdate(1, update({ active: 40, percent: 12 }), false),
      tracker.handleProgressUpdate(1, update({ active: 45, percent: 13 }), true)
    ]);
    const item = await LearningStore.getByUrl(URL_A);
    expect(item?.activeSeconds).toBe(45);
    expect(item?.completionPercent).toBe(13);
  });

  it('does not un-finish a finished item or count the finish twice', async () => {
    const tracker = new TabTracker();
    await tracker.handleProgressUpdate(1, update({ active: 30, percent: 95 }), false);
    expect((await LearningStore.getByUrl(URL_A))?.status).toBe('completed');

    // Re-opened from the start, then watched to the end again
    await tracker.handleProgressUpdate(2, update({ sessionId: 's2', active: 20, percent: 0 }), false);
    expect((await LearningStore.getByUrl(URL_A))?.status).toBe('completed');
    await tracker.handleProgressUpdate(2, update({ sessionId: 's2', active: 40, percent: 96 }), false);

    expect((await StatsStore.get()).sessionsFinished).toBe(1);
  });

  it('keeps a pending reminder when progress is reported', async () => {
    const tracker = new TabTracker();
    await tracker.handleProgressUpdate(1, update({ active: 30, percent: 10 }), false);
    const item = (await LearningStore.getByUrl(URL_A))!;
    await LearningStore.updateStatus(item.id, 'snoozed', 123456);

    await tracker.handleProgressUpdate(1, update({ active: 60, percent: 30 }), false);
    const after = (await LearningStore.getByUrl(URL_A))!;
    expect(after.status).toBe('snoozed');
    expect(after.scheduledTime).toBe(123456);
    expect(after.completionPercent).toBe(30);
  });

  it('drops a pending reminder once the item is finished', async () => {
    const tracker = new TabTracker();
    await tracker.handleProgressUpdate(1, update({ active: 30, percent: 10 }), false);
    const item = (await LearningStore.getByUrl(URL_A))!;
    await LearningStore.updateStatus(item.id, 'snoozed', Date.now() + 3_600_000);

    await tracker.handleProgressUpdate(1, update({ active: 90, percent: 97 }), false);
    const after = (await LearningStore.getByUrl(URL_A))!;
    expect(after.status).toBe('completed');
    expect(after.scheduledTime).toBeUndefined();
  });
});
