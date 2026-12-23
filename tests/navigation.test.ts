import { describe, it, expect, vi, afterEach } from 'vitest';
import { watchUrlChanges } from '../src/content/navigation';
import { pinToPreviousPage } from '../src/content/snapshot';
import { ExtractedLearningData } from '../src/parsers/types';

describe('watchUrlChanges', () => {
  afterEach(() => {
    vi.useRealTimers();
    delete (window as any).navigation;
  });

  it('checks on popstate, YouTube navigation events and the Navigation API', () => {
    const nav = new EventTarget();
    (window as any).navigation = nav;
    const onCheck = vi.fn();
    const onBeforeChange = vi.fn();
    const stop = watchUrlChanges({ onCheck, onBeforeChange });

    window.dispatchEvent(new PopStateEvent('popstate'));
    nav.dispatchEvent(new Event('currententrychange'));
    document.dispatchEvent(new Event('yt-navigate-finish'));
    expect(onCheck).toHaveBeenCalledTimes(3);

    document.dispatchEvent(new Event('yt-navigate-start'));
    expect(onBeforeChange).toHaveBeenCalledTimes(1);

    stop();
    window.dispatchEvent(new PopStateEvent('popstate'));
    nav.dispatchEvent(new Event('currententrychange'));
    document.dispatchEvent(new Event('yt-navigate-start'));
    expect(onCheck).toHaveBeenCalledTimes(3);
    expect(onBeforeChange).toHaveBeenCalledTimes(1);
  });

  it('falls back to polling and stops polling when disposed', () => {
    vi.useFakeTimers();
    const onCheck = vi.fn();
    const stop = watchUrlChanges({ onCheck, pollMs: 1000 });
    vi.advanceTimersByTime(3000);
    expect(onCheck).toHaveBeenCalledTimes(3);
    stop();
    vi.advanceTimersByTime(3000);
    expect(onCheck).toHaveBeenCalledTimes(3);
  });
});

describe('pinToPreviousPage', () => {
  const previous: ExtractedLearningData = {
    title: 'Video A',
    subtitle: 'Channel A',
    url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA',
    thumbnail: 'https://img.youtube.com/vi/AAAAAAAAAAA/hqdefault.jpg',
    type: 'watching',
    source: 'youtube',
    favicon: '',
    tags: ['Video', 'Channel A'],
    resumePoint: { timestamp: 290 },
    completionPercent: 48,
    estimatedRemainingMinutes: 6,
    metadata: { channel: 'Channel A', duration: 600 }
  };
  const fresh: ExtractedLearningData = {
    ...previous,
    title: 'Video B',
    subtitle: 'Channel B',
    url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA',
    thumbnail: 'b.jpg',
    tags: ['Video', 'Channel B'],
    resumePoint: { timestamp: 300 },
    completionPercent: 50,
    estimatedRemainingMinutes: 5,
    metadata: { channel: 'Channel B', duration: 900 }
  };

  it('keeps progress from the recorded state but identity from the previous page', () => {
    const out = pinToPreviousPage(fresh, previous);
    expect(out.title).toBe('Video A');
    expect(out.subtitle).toBe('Channel A');
    expect(out.thumbnail).toBe(previous.thumbnail);
    expect(out.metadata.channel).toBe('Channel A');
    expect(out.tags).toEqual(previous.tags);
    expect(out.resumePoint.timestamp).toBe(300);
    expect(out.completionPercent).toBe(50);
    expect(out.estimatedRemainingMinutes).toBe(5);
  });

  it('rescales reading time from the previous page instead of the new page length', () => {
    const article = { ...previous, type: 'articles' as const, source: 'medium' as const, completionPercent: 20, estimatedRemainingMinutes: 8 };
    // The next page is a 40-minute read; that must not leak into the old article.
    const next = { ...article, completionPercent: 60, estimatedRemainingMinutes: 16 };
    expect(pinToPreviousPage(next, article).estimatedRemainingMinutes).toBe(4);
    expect(pinToPreviousPage({ ...next, completionPercent: 100 }, article).estimatedRemainingMinutes).toBe(0);
    expect(pinToPreviousPage(next, { ...article, completionPercent: 100 }).estimatedRemainingMinutes).toBe(0);
  });
});
