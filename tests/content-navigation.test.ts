// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=AAAAAAAAAAA" }
import { describe, it, expect, vi, beforeAll } from 'vitest';

/**
 * Loads the real content script into jsdom and replays YouTube's SPA behaviour:
 * the same <video> element is reused, and by the time the URL change is
 * noticed the DOM already shows the next video.
 */

const sent: any[] = [];
const runtimeListeners: Array<(msg: any, sender: any, respond: (r: any) => void) => any> = [];

(globalThis as any).chrome = {
  runtime: {
    sendMessage: vi.fn((msg: any, cb?: (r: any) => void) => {
      sent.push(JSON.parse(JSON.stringify(msg)));
      if (cb) cb({ item: null });
      return Promise.resolve({ status: 'ok' });
    }),
    onMessage: { addListener: (fn: any) => runtimeListeners.push(fn) }
  },
  storage: {
    local: { get: (_keys: any, cb: (r: any) => void) => cb({}) },
    onChanged: { addListener: () => {} }
  }
};

const video = document.createElement('video');
let videoTime = 0;
let videoDuration = 0;
Object.defineProperty(video, 'currentTime', { get: () => videoTime, set: (v) => { videoTime = v; } });
Object.defineProperty(video, 'duration', { get: () => videoDuration });

function showVideo(title: string, channel: string, time: number, duration: number) {
  document.querySelector('h1')?.remove();
  document.querySelector('#owner')?.remove();
  const h1 = document.createElement('h1');
  h1.className = 'title';
  h1.textContent = title;
  const owner = document.createElement('div');
  owner.id = 'owner';
  owner.innerHTML = `<div id="channel-name"><a>${channel}</a></div>`;
  document.body.prepend(owner);
  document.body.prepend(h1);
  videoTime = time;
  videoDuration = duration;
  video.dispatchEvent(new Event('timeupdate'));
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const progressFor = (id: string) =>
  sent.filter((m) => m.type === 'LEARNING_PROGRESS_UPDATE' && m.data.url.includes(id));

describe('content script SPA navigation', () => {
  beforeAll(async () => {
    expect(window.location.href).toBe('https://www.youtube.com/watch?v=AAAAAAAAAAA');
    document.body.appendChild(video);
    showVideo('Video A', 'Channel A', 0, 600);
    await import('../src/content/content-script');
    await flush(); // settings load -> session starts
    await new Promise((r) => setTimeout(r, 1300)); // first parse runs 1.2s into a session
  });

  it('reports the outgoing video with its own title and timestamp, not the next one', async () => {
    showVideo('Video A', 'Channel A', 300, 600);
    const navStart = sent.length;

    // Worst case: URL changes, then the DOM and reused <video> switch to B,
    // and only then is the change noticed (no yt-navigate-start).
    history.pushState(null, '', '/watch?v=BBBBBBBBBBB');
    showVideo('Video B', 'Channel B', 0, 900);
    document.dispatchEvent(new Event('yt-navigate-finish'));
    await flush();

    const final = progressFor('AAAAAAAAAAA').filter((m) => m.isFinal).at(-1);
    expect(final).toBeDefined();
    expect(final.data.title).toBe('Video A');
    expect(final.data.subtitle).toBe('Channel A');
    expect(final.data.resumePoint.timestamp).toBe(300);
    expect(final.data.completionPercent).toBe(50);

    // After navigation began, nothing may report A with B's identity or B's reset timestamp.
    const afterNav = sent.slice(navStart).filter((m) => m.type === 'LEARNING_PROGRESS_UPDATE' && m.data.url.includes('AAAAAAAAAAA'));
    expect(afterNav.length).toBeGreaterThan(0);
    for (const m of afterNav) {
      expect(m.data.title).not.toBe('Video B');
      expect(m.data.resumePoint.timestamp).not.toBe(0);
    }
  });

  it('starts a fresh session for the next video', async () => {
    showVideo('Video B', 'Channel B', 120, 900);
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });

    const b = progressFor('BBBBBBBBBBB').at(-1);
    expect(b.data.title).toBe('Video B');
    expect(b.data.resumePoint.timestamp).toBe(120);
  });

  it('keeps the same session when only &t= or the hash changes', async () => {
    const before = sent.length;
    history.replaceState(null, '', '/watch?v=BBBBBBBBBBB&t=120s');
    document.dispatchEvent(new Event('yt-navigate-finish'));
    history.replaceState(null, '', '/watch?v=BBBBBBBBBBB&t=120s#comments');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await flush();
    // No teardown => no final progress message was sent.
    expect(sent.slice(before).filter((m) => m.isFinal)).toHaveLength(0);
  });

  it('saves the outgoing video when YouTube announces navigation before swapping the DOM', async () => {
    showVideo('Video B', 'Channel B', 450, 900);
    const before = sent.length;
    document.dispatchEvent(new Event('yt-navigate-start'));
    const flushed = sent.slice(before).filter((m) => m.type === 'LEARNING_PROGRESS_UPDATE');
    expect(flushed).toHaveLength(1);
    expect(flushed[0].data.title).toBe('Video B');
    expect(flushed[0].data.resumePoint.timestamp).toBe(450);
  });

  it('sends nothing for a page left before it was ever parsed', async () => {
    history.pushState(null, '', '/watch?v=DDDDDDDDDDD');
    showVideo('Video D', 'Channel D', 0, 300);
    document.dispatchEvent(new Event('yt-navigate-finish'));
    await flush();
    history.pushState(null, '', '/watch?v=EEEEEEEEEEE');
    showVideo('Video E', 'Channel E', 0, 300);
    document.dispatchEvent(new Event('yt-navigate-finish'));
    await flush();
    expect(progressFor('DDDDDDDDDDD')).toHaveLength(0);
    for (const m of progressFor('CCCCCCCCCCC')) expect(m.data.title).toBe('Video C');
  });

  it('re-checks the URL when the background forwards tabs.onUpdated', async () => {
    history.pushState(null, '', '/watch?v=CCCCCCCCCCC');
    showVideo('Video C', 'Channel C', 0, 300);
    runtimeListeners.forEach((fn) => fn({ type: 'URL_CHANGED' }, {}, () => {}));
    await flush();

    const finalB = progressFor('BBBBBBBBBBB').filter((m) => m.isFinal).at(-1);
    expect(finalB.data.title).toBe('Video B');
    expect(finalB.data.resumePoint.timestamp).toBe(450);
  });
});
