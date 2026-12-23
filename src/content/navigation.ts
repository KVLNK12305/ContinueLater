/**
 * Detects in-page (SPA) navigation from a content script.
 *
 * Content scripts run in an isolated world, so patching `history.pushState`
 * never sees the page's own calls. DOM events do cross worlds, so we listen to:
 *  - Navigation API `currententrychange` (fires as soon as the URL changes; Chromium, newer Firefox)
 *  - YouTube's `yt-navigate-start` (before the DOM is swapped) and `yt-navigate-finish`
 *  - `popstate` (back/forward)
 * plus a slow polling fallback for anything else. The background worker also
 * forwards `tabs.onUpdated` URL changes as a `URL_CHANGED` message.
 *
 * `onCheck` may be called several times per navigation; it must be idempotent.
 */
export interface UrlWatchOptions {
  onCheck: () => void;
  /** Called while the old page is still in the DOM, when the site announces a navigation in advance. */
  onBeforeChange?: () => void;
  pollMs?: number;
}

export function watchUrlChanges({ onCheck, onBeforeChange, pollMs = 2000 }: UrlWatchOptions): () => void {
  const cleanups: Array<() => void> = [];
  const listen = (target: EventTarget | undefined | null, event: string, fn: () => void) => {
    if (!target?.addEventListener) return;
    target.addEventListener(event, fn);
    cleanups.push(() => target.removeEventListener(event, fn));
  };

  const check = () => onCheck();

  listen(window, 'popstate', check);
  listen((window as any).navigation as EventTarget | undefined, 'currententrychange', check);
  listen(document, 'yt-navigate-finish', check);
  if (onBeforeChange) listen(document, 'yt-navigate-start', onBeforeChange);

  const timer = setInterval(check, pollMs);
  cleanups.push(() => clearInterval(timer));

  return () => cleanups.forEach((fn) => fn());
}
