import { getParserForUrl } from '../parsers/registry';
import { PageObserver, ObserverState } from './observer';
import { watchUrlChanges } from './navigation';
import { pinToPreviousPage } from './snapshot';
import { canonicalUrl } from '../utils/url';
import { ExtractedLearningData } from '../parsers/types';
import { generateId } from '../utils/id';
import { SettingsStore } from '../storage/settings-store';
import { DEFAULT_SETTINGS, UserSettings } from '../types/settings';

(function initContinueLaterContentScript() {
  if ((window as any).__continueLaterInitialized) return;
  (window as any).__continueLaterInitialized = true;

  let currentUrl = window.location.href;
  // Identity of the page this session belongs to (ignores #hash, &t=, tracking params).
  let currentKey = canonicalUrl(currentUrl);
  // Last observer state and parse taken while currentUrl was still the page on screen.
  let lastState: ObserverState | null = null;
  let lastParsed: ExtractedLearningData | null = null;
  // False between sessions, while the next page's observer is being set up.
  let sessionReady = false;
  let parser = getParserForUrl(currentUrl);
  let sessionId = generateId();
  let observer = new PageObserver();
  let cachedSettings: UserSettings = DEFAULT_SETTINGS;

  function formatTimestamp(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const hrs = Math.floor(mins / 60);
    if (hrs > 0) {
      return `${hrs}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  // Floating Continuity HUD Pill
  function showContinuityPill(
    percent: number,
    isPrompt = false,
    onConfirm?: () => void,
    customText?: string
  ) {
    if (!document.body) return;
    const existing = document.getElementById('continue-later-hud-pill');
    if (existing) existing.remove();

    // Same palette as the popup's toast: warm ink, paper text, one ribbon-red action.
    const pill = document.createElement('div');
    pill.id = 'continue-later-hud-pill';
    pill.setAttribute('role', 'status');
    pill.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 4px 4px 12px;
      min-height: 40px;
      background: #1f1b16;
      color: #f7f4ee;
      font: 500 12px/1.4 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      letter-spacing: normal;
      border-radius: 10px;
      border: 1px solid rgba(247, 244, 238, 0.12);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      cursor: default;
      user-select: none;
      opacity: 0;
      transform: translateY(6px);
      transition: opacity 0.2s cubic-bezier(0.22, 1, 0.36, 1), transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    `;

    const button = (label: string, primary: boolean) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = `
        all: unset;
        box-sizing: border-box;
        height: 32px;
        padding: 0 10px;
        border-radius: 6px;
        font: 500 12px/32px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
        cursor: pointer;
        color: ${primary ? '#1a110c' : '#f0a07f'};
        background: ${primary ? '#e2774f' : 'transparent'};
      `;
      b.onfocus = () => { b.style.outline = '2px solid #e2774f'; b.style.outlineOffset = '2px'; };
      b.onblur = () => { b.style.outline = 'none'; };
      return b;
    };

    const textSpan = document.createElement('span');
    textSpan.style.cssText = 'font-variant-numeric: tabular-nums; white-space: nowrap;';
    textSpan.textContent = customText || (isPrompt ? `You stopped at ${percent}%` : `Back at ${percent}%`);
    pill.appendChild(textSpan);

    if (isPrompt && onConfirm) {
      const resumeBtn = button('Resume', true);
      resumeBtn.onclick = (e) => {
        e.stopPropagation();
        onConfirm();
        pill.remove();
      };
      pill.appendChild(resumeBtn);
    } else {
      const topBtn = button('Back to top', false);
      topBtn.onclick = (e) => {
        e.stopPropagation();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        pill.remove();
      };
      pill.appendChild(topBtn);
    }

    const closeBtn = button('', false);
    closeBtn.setAttribute('aria-label', 'Dismiss');
    closeBtn.style.color = 'rgba(247, 244, 238, 0.6)';
    closeBtn.style.padding = '0 8px';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [k, v] of Object.entries({ width: '14', height: '14', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round' })) {
      svg.setAttribute(k, v);
    }
    svg.style.cssText = 'display:block;margin-top:9px';
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M18 6 6 18M6 6l12 12');
    svg.appendChild(path);
    closeBtn.appendChild(svg);
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      pill.remove();
    };
    pill.appendChild(closeBtn);

    document.body.appendChild(pill);

    // Trigger animate-in
    requestAnimationFrame(() => {
      pill.style.opacity = '1';
      pill.style.transform = 'translateY(0)';
    });

    // Auto dismiss after 5 seconds if not a prompt
    if (!isPrompt) {
      setTimeout(() => {
        if (pill.parentNode) {
          pill.style.opacity = '0';
          pill.style.transform = 'translateY(6px)';
          setTimeout(() => pill.remove(), 200);
        }
      }, 4500);
    }
  }

  // Smooth scroll restoration helper
  function restoreScrollPosition(percent: number) {
    if (percent <= 0 || percent > 100) return;

    const performScroll = () => {
      const docsEditor = document.querySelector('.kix-appview-editor');
      if (docsEditor && docsEditor.scrollHeight > docsEditor.clientHeight) {
        const targetTop = ((docsEditor.scrollHeight - docsEditor.clientHeight) * percent) / 100;
        docsEditor.scrollTo({ top: targetTop, behavior: 'smooth' });
        showContinuityPill(percent);
        return;
      }

      const docEl = document.documentElement;
      const body = document.body;
      const scrollHeight = Math.max(docEl.scrollHeight, body?.scrollHeight || 0) - window.innerHeight;
      if (scrollHeight > 20) {
        const targetTop = (scrollHeight * percent) / 100;
        window.scrollTo({ top: targetTop, behavior: 'smooth' });
        showContinuityPill(percent);
      }
    };

    setTimeout(performScroll, 350);
    setTimeout(performScroll, 1200);
  }

  // Video timestamp restoration helper
  function restoreVideoTimestamp(timestamp: number) {
    if (timestamp <= 0) return;
    let attempts = 0;

    const attemptSeek = () => {
      const video = document.querySelector('video');
      if (video && video.readyState >= 1) {
        video.currentTime = timestamp;
        video.play().catch(() => {});
        showContinuityPill(0, false, undefined, `Back at ${formatTimestamp(timestamp)}`);
        return;
      }
      if (attempts < 10) {
        attempts += 1;
        setTimeout(attemptSeek, 500);
      }
    };

    attemptSeek();
  }

  // Check for resume parameters on load
  function checkForResumeTrigger() {
    try {
      // 1. Check URL hash (e.g. #cl-resume=45)
      const hashMatch = window.location.hash.match(/#cl-resume=(\d+)/);
      if (hashMatch) {
        const percent = parseInt(hashMatch[1], 10);
        if (percent > 0) {
          restoreScrollPosition(percent);
          if (history.replaceState) {
            const cleanHash = window.location.hash.replace(/#cl-resume=\d+/, '');
            history.replaceState(null, '', window.location.pathname + window.location.search + cleanHash);
          }
          return;
        }
      }

      // 2. Query background for existing unfinished session
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({
          type: 'GET_SESSION_RESUME_INFO',
          url: currentUrl
        }, (res) => {
          const item = res?.item;
          if (!item?.resumePoint) return;

          // YouTube video timestamp prompt (skip if URL already specifies ?t=)
          if (item.source === 'youtube' && item.resumePoint.timestamp && item.resumePoint.timestamp >= 5) {
            const urlObj = new URL(currentUrl);
            if (!urlObj.searchParams.has('t')) {
              const ts = item.resumePoint.timestamp;
              showContinuityPill(
                item.completionPercent || 0,
                true,
                () => restoreVideoTimestamp(ts),
                `Resume at ${formatTimestamp(ts)}?`
              );
            }
            return;
          }

          // Article / Docs scroll position prompt
          if (
            item.source !== 'youtube' &&
            item.source !== 'pdf' &&
            item.resumePoint.scrollPercent &&
            item.resumePoint.scrollPercent >= 5
          ) {
            const pct = item.resumePoint.scrollPercent;
            showContinuityPill(pct, true, () => {
              restoreScrollPosition(pct);
            });
          }
        });
      }
    } catch {
      // Ignore errors in sandboxed environments
    }
  }

  const isStillOnSessionPage = () => canonicalUrl(window.location.href) === currentKey;

  function sendProgressToBackground(isFinal = false, isManual = false) {
    try {
      // Skip automatic capture of generic/search pages unless user explicitly opted in
      if (!isManual && !cachedSettings.captureOnAnySite && (parser.name === 'generic' || parser.name === 'google-search')) {
        return null;
      }

      if (!sessionReady) return null;

      // If the URL already moved on, the DOM belongs to the next page: report the
      // session page from what was recorded before the change, or not at all.
      const pageChanged = !isStillOnSessionPage();
      if (pageChanged && (!lastParsed || !lastState)) return null;
      const state = pageChanged ? lastState! : observer.getState();

      // Active seconds, not wall-clock: a tab left open in the background is not learning.
      const timeSpent = observer.getActiveSeconds();
      let extracted = parser.parse(document, currentUrl, {
        scrollPercent: state.scrollPercent,
        currentTime: state.currentTime,
        duration: state.duration,
        pageNumber: state.pageNumber,
        totalPages: state.totalPages,
        timeSpent
      });

      if (pageChanged) {
        extracted = pinToPreviousPage(extracted, lastParsed!);
      } else {
        lastParsed = extracted;
        lastState = state;
      }

      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({
          type: 'LEARNING_PROGRESS_UPDATE',
          sessionId,
          isFinal,
          isManual,
          timeSpent,
          data: extracted,
          isIdle: state.isIdle
        }).catch(() => {
          // Extension context reloaded or closed
        });
      }
      return extracted;
    } catch (e) {
      return null;
    }
  }

  async function startSession() {
    // Reset synchronously so nothing can report the new URL with the old page's state.
    sessionReady = false;
    observer.stop();
    parser = getParserForUrl(currentUrl);
    sessionId = generateId();
    lastState = null;
    lastParsed = null;
    const urlAtStart = currentUrl;

    cachedSettings = await SettingsStore.get().catch(() => DEFAULT_SETTINGS);
    // A newer navigation started its own session while we were waiting.
    if (currentUrl !== urlAtStart && canonicalUrl(currentUrl) !== canonicalUrl(urlAtStart)) return;

    observer = new PageObserver(cachedSettings.idleTimeoutMinutes || 5);
    observer.subscribe((state) => {
      // Ignore events from the next page (e.g. a reused <video> restarting at 0:00).
      if (isStillOnSessionPage()) lastState = state;
    });
    observer.start();
    sessionReady = true;

    setTimeout(() => sendProgressToBackground(false), 1200);

    observer.onAutosave(() => {
      sendProgressToBackground(false);
    });

    checkForResumeTrigger();
  }

  function teardownSession(isFinal = true) {
    sendProgressToBackground(isFinal);
    observer.stop();
  }

  // Handle SPA URL change (e.g. YouTube next video, GitHub tab change, Substack)
  function handleUrlChange() {
    const href = window.location.href;
    if (href === currentUrl) return;
    if (canonicalUrl(href) === currentKey) {
      // Same content (hash, &t=, or tracking params changed): keep the session.
      currentUrl = href;
      return;
    }
    teardownSession(true);
    currentUrl = href;
    currentKey = canonicalUrl(href);
    startSession();
  }

  watchUrlChanges({
    onCheck: handleUrlChange,
    // YouTube announces navigation before swapping the DOM: save the outgoing video now.
    onBeforeChange: () => {
      if (isStillOnSessionPage()) sendProgressToBackground(false);
    }
  });

  // Listen to manual capture requests from Popup or Context Menu
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg.type === 'URL_CHANGED') {
        handleUrlChange();
        return;
      }
      if (msg.type === 'MANUAL_CAPTURE_REQUEST') {
        handleUrlChange();
        const extracted = sendProgressToBackground(false, true);
        if (!extracted) {
          // Let the background fall back to its own snapshot of the page.
          sendResponse({ status: 'unavailable' });
          return;
        }
        sendResponse({ status: 'ok' });
        showContinuityPill(extracted.completionPercent || 0);
        return;
      }
    });
  }

  // Flush progress reliably when tab becomes hidden (before beforeunload)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      sendProgressToBackground(false);
    }
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      // Items and stats change every few seconds; only a settings change matters here.
      if (area !== 'local' || !(SettingsStore.KEY in changes)) return;
      SettingsStore.get().then((s) => {
        cachedSettings = s;
      }).catch(() => {});
    });
  }

  // Final update on page unload / navigate away
  const handleUnload = () => {
    teardownSession(true);
  };

  window.addEventListener('beforeunload', handleUnload);
  window.addEventListener('pagehide', handleUnload);

  // Kick off initial session
  startSession();
})();
