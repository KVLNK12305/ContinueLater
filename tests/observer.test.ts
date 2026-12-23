import { describe, it, expect, vi, afterEach } from 'vitest';
import { PageObserver } from '../src/content/observer';

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
}

describe('PageObserver active time', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    setVisibility('visible');
  });

  it('counts only visible, non-idle time', () => {
    vi.useFakeTimers();
    setVisibility('visible');
    const obs = new PageObserver(1); // idle after 1 minute without input
    obs.start();

    vi.advanceTimersByTime(30_000);
    expect(obs.getActiveSeconds()).toBe(30);

    setVisibility('hidden');
    vi.advanceTimersByTime(60 * 60_000); // an hour in a background tab
    expect(obs.getActiveSeconds()).toBe(30);

    setVisibility('visible');
    // Back to visible, but nobody touched the page for over a minute: idle, not counted.
    vi.advanceTimersByTime(5 * 60_000);
    expect(obs.getActiveSeconds()).toBe(30);

    // Input resumes counting
    window.dispatchEvent(new Event('mousemove'));
    vi.advanceTimersByTime(10_000);
    expect(obs.getActiveSeconds()).toBe(40);
    obs.stop();
  });

  it('keeps counting while a video plays even without mouse or keyboard input', () => {
    vi.useFakeTimers();
    setVisibility('visible');
    const video = document.createElement('video');
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    Object.defineProperty(video, 'ended', { value: false, configurable: true });
    document.body.appendChild(video);

    const obs = new PageObserver(1);
    obs.start();
    vi.advanceTimersByTime(10 * 60_000);
    expect(obs.getActiveSeconds()).toBe(600);

    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    vi.advanceTimersByTime(10 * 60_000);
    expect(obs.getActiveSeconds()).toBe(600);
    obs.stop();
  });
});
