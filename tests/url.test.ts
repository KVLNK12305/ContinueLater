import { describe, it, expect, beforeEach } from 'vitest';
import { canonicalUrl } from '../src/utils/url';
import { safeUrlId, buildResumeUrl } from '../src/utils/resume';
import { LearningObject } from '../src/types/learning-object';

const store: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => store[key] || null,
  setItem: (key: string, value: string) => { store[key] = value; },
  removeItem: (key: string) => { delete store[key]; },
  clear: () => { for (const key of Object.keys(store)) delete store[key]; },
  key: (index: number) => Object.keys(store)[index] || null,
  get length() { return Object.keys(store).length; }
};
Object.defineProperty(globalThis, 'localStorage', { value: mockLocalStorage, writable: true });

const VIDEO = 'https://www.youtube.com/watch?v=aircAruvnKk';

const baseItem: LearningObject = {
  id: safeUrlId(VIDEO),
  type: 'watching',
  title: 'Transformers',
  subtitle: '3Blue1Brown',
  url: VIDEO,
  thumbnail: '',
  resumePoint: { timestamp: 345 },
  completionPercent: 45,
  estimatedRemainingMinutes: 12,
  firstSeen: 1_000,
  lastSeen: 2_000,
  source: 'youtube',
  tags: ['Video'],
  favicon: '',
  readingProgress: 0,
  watchProgress: 45,
  status: 'unfinished',
  metadata: {},
  schemaVersion: 2
};

describe('canonicalUrl', () => {
  it('collapses every YouTube URL form for one video onto a single URL', () => {
    const variants = [
      VIDEO,
      `${VIDEO}&t=345s`,
      `https://www.youtube.com/watch?t=12&v=aircAruvnKk`,
      `${VIDEO}&list=PLZHQObOWTQDNU6R1_67000Dx_ZCJB-3pi&index=2&pp=iAQB`,
      'https://m.youtube.com/watch?v=aircAruvnKk',
      'https://youtube.com/watch?v=aircAruvnKk&feature=share',
      'https://youtu.be/aircAruvnKk?si=AbCdEf&t=40',
      'https://www.youtube.com/shorts/aircAruvnKk'
    ];
    for (const v of variants) expect(canonicalUrl(v)).toBe(VIDEO);
  });

  it('keeps different videos distinct', () => {
    expect(canonicalUrl('https://www.youtube.com/watch?v=kCc8FmEb1nY')).not.toBe(canonicalUrl(VIDEO));
  });

  it('strips fragments, trailing slashes and tracking params but keeps content params', () => {
    expect(canonicalUrl('https://example.com/post/#cl-resume=62')).toBe('https://example.com/post');
    expect(canonicalUrl('https://example.com/post?utm_source=x&utm_medium=y&fbclid=z')).toBe('https://example.com/post');
    expect(canonicalUrl('https://example.com/search?q=raft&page=2')).toBe(canonicalUrl('https://example.com/search?page=2&q=raft'));
    expect(canonicalUrl('https://example.com/search?q=raft')).not.toBe(canonicalUrl('https://example.com/search?q=paxos'));
    expect(canonicalUrl('https://example.com/')).toBe('https://example.com');
  });

  it('drops host-specific attribution params', () => {
    expect(canonicalUrl('https://medium.com/@a/post-123?source=post_page-----abc')).toBe('https://medium.com/@a/post-123');
    expect(canonicalUrl('https://x.substack.com/p/slug?r=abc&s=r')).toBe('https://x.substack.com/p/slug');
  });

  it('leaves non-http URLs and unparsable input usable', () => {
    expect(canonicalUrl('file:///home/me/paper.pdf#page=4')).toBe('file:///home/me/paper.pdf');
    expect(canonicalUrl('not a url/')).toBe('not a url');
  });

  it('gives a resume URL the same id as the item it came from', () => {
    expect(safeUrlId(buildResumeUrl(baseItem))).toBe(baseItem.id);
    const article = { ...baseItem, source: 'medium' as const, url: 'https://medium.com/@a/p', resumePoint: { scrollPercent: 40 } };
    expect(safeUrlId(buildResumeUrl(article))).toBe(safeUrlId(article.url));
  });
});

describe('LearningStore duplicate handling', () => {
  beforeEach(() => mockLocalStorage.clear());

  it('updates the existing item when a resumed URL reports progress', async () => {
    const { LearningStore } = await import('../src/storage/learning-store');
    await LearningStore.save(baseItem);

    const resumed = `${VIDEO}&t=345s`;
    expect((await LearningStore.getByUrl(resumed))?.id).toBe(baseItem.id);

    await LearningStore.save({ ...baseItem, id: 'some_other_id', url: canonicalUrl(resumed), completionPercent: 60 });
    const all = await LearningStore.getAll();
    expect(all.length).toBe(1);
    expect(all[0].id).toBe(baseItem.id); // id preserved so reminder alarms still match
    expect(all[0].completionPercent).toBe(60);
  });
});

describe('v3 migration', () => {
  beforeEach(() => mockLocalStorage.clear());

  it('merges existing duplicates without losing progress, reminders or timestamps', async () => {
    const { migrateStorageIfNeeded } = await import('../src/storage/migration');
    const { LearningStore } = await import('../src/storage/learning-store');

    const original = { ...baseItem, status: 'snoozed' as const, scheduledTime: 9_999, completionPercent: 70, resumePoint: { timestamp: 600 } };
    const dupe = {
      ...baseItem,
      id: 'item_dupe',
      url: `${VIDEO}&t=345s`,
      firstSeen: 5_000,
      lastSeen: 8_000,
      completionPercent: 30,
      resumePoint: { timestamp: 200 }
    };
    const other = { ...baseItem, id: 'item_other', url: 'https://example.com/a/?utm_source=x', source: 'generic' as const, lastSeen: 3_000 };

    localStorage.setItem('continue_later_items', JSON.stringify([dupe, original, other]));
    localStorage.setItem('continue_later_schema_version', '2');

    await migrateStorageIfNeeded();

    const items = await LearningStore.getAll();
    expect(items.length).toBe(2);

    const video = items.find((i) => i.source === 'youtube')!;
    expect(video.id).toBe(baseItem.id);       // kept the id with the pending reminder
    expect(video.status).toBe('snoozed');
    expect(video.scheduledTime).toBe(9_999);
    expect(video.url).toBe(VIDEO);
    expect(video.firstSeen).toBe(1_000);      // earliest
    expect(video.lastSeen).toBe(8_000);       // not bumped to "now"
    expect(video.completionPercent).toBe(70); // furthest progress wins
    expect(video.resumePoint.timestamp).toBe(600);

    const page = items.find((i) => i.id === 'item_other')!;
    expect(page.url).toBe('https://example.com/a');
    expect(page.lastSeen).toBe(3_000);
  });
});
