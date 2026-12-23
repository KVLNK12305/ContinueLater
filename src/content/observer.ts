export interface ObserverState {
  scrollPercent: number;
  currentTime: number;
  duration: number;
  pageNumber: number;
  totalPages: number;
  isIdle: boolean;
}

export type ObserverCallback = (state: ObserverState) => void;

export class PageObserver {
  private state: ObserverState = {
    scrollPercent: 0,
    currentTime: 0,
    duration: 0,
    pageNumber: 1,
    totalPages: 1,
    isIdle: false
  };

  private callbacks: ObserverCallback[] = [];
  private scrollListener: (() => void) | null = null;
  private scrollContainerEl: Element | null = null;
  private videoListeners: Array<{ element: HTMLVideoElement; event: string; fn: any }> = [];
  private observedVideos: WeakSet<HTMLVideoElement> = new WeakSet();
  private videoMutationObserver: MutationObserver | null = null;
  private idleListener: (() => void) | null = null;
  private pdfHashListener: (() => void) | null = null;
  private idleTimer: any = null;
  private idleTimeoutMs = 5 * 60 * 1000; // 5 minutes

  // Active engagement variables
  private activeTimeMs = 0; // since last autosave
  private activeSeconds = 0; // whole session
  private videos: HTMLVideoElement[] = [];
  private activeTimeInterval: any = null;
  private onAutosaveCallbacks: Array<() => void> = [];

  constructor(idleMinutes = 5) {
    this.idleTimeoutMs = Math.max(1, idleMinutes) * 60 * 1000;
  }

  public start(): void {
    this.initScrollTracking();
    this.initVideoTracking();
    this.initPdfTracking();
    this.initIdleTracking();
    this.startActiveTimeTracking();
  }

  public subscribe(callback: ObserverCallback): () => void {
    this.callbacks.push(callback);
    return () => {
      this.callbacks = this.callbacks.filter((cb) => cb !== callback);
    };
  }

  public onAutosave(callback: () => void): () => void {
    this.onAutosaveCallbacks.push(callback);
    return () => {
      this.onAutosaveCallbacks = this.onAutosaveCallbacks.filter((cb) => cb !== callback);
    };
  }

  /** Seconds the page was visible and the user was interacting or watching a playing video. */
  public getActiveSeconds(): number {
    return this.activeSeconds;
  }

  private isMediaPlaying(): boolean {
    return this.videos.some((v) => v.isConnected && !v.paused && !v.ended);
  }

  public getState(): ObserverState {
    return { ...this.state };
  }

  private notify(): void {
    const currentState = this.getState();
    this.callbacks.forEach((cb) => cb(currentState));
  }

  private triggerAutosave(): void {
    this.onAutosaveCallbacks.forEach((cb) => {
      try {
        cb();
      } catch (e) {
        console.error('[PageObserver] Error in autosave callback:', e);
      }
    });
  }

  private startActiveTimeTracking(): void {
    if (this.activeTimeInterval) clearInterval(this.activeTimeInterval);
    this.activeTimeInterval = setInterval(() => {
      // Active = page visible AND (recent input OR a video is playing; watching needs no mouse movement)
      const isVisible = typeof document !== 'undefined' ? document.visibilityState === 'visible' : true;
      if (isVisible && (!this.state.isIdle || this.isMediaPlaying())) {
        this.activeSeconds += 1;
        this.activeTimeMs += 1000;
        if (this.activeTimeMs >= 20000) { // 20s threshold for autosave
          this.activeTimeMs = 0;
          this.triggerAutosave();
        }
      }
    }, 1000);
  }

  private initScrollTracking(): void {
    let ticking = false;
    this.scrollListener = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          this.updateScrollPercent();
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', this.scrollListener, { passive: true });
    // Google Docs scrolls inside .kix-appview-editor rather than window
    const docsEditor = typeof document !== 'undefined' ? document.querySelector('.kix-appview-editor') : null;
    if (docsEditor) {
      this.scrollContainerEl = docsEditor;
      docsEditor.addEventListener('scroll', this.scrollListener, { passive: true });
    }
    this.updateScrollPercent();
  }

  private updateScrollPercent(): void {
    if (this.scrollContainerEl && this.scrollContainerEl.scrollHeight > this.scrollContainerEl.clientHeight) {
      const scrollable = this.scrollContainerEl.scrollHeight - this.scrollContainerEl.clientHeight;
      const rawPercent = (this.scrollContainerEl.scrollTop / scrollable) * 100;
      this.state.scrollPercent = Math.min(100, Math.max(0, Math.round(rawPercent)));
    } else {
      const docEl = document.documentElement;
      const body = document.body;
      const scrollTop = window.pageYOffset || docEl?.scrollTop || body?.scrollTop || 0;
      const scrollHeight = Math.max(docEl?.scrollHeight || 0, body?.scrollHeight || 0) - window.innerHeight;

      // Never falsely report 100% on non-scrollable views (e.g. PDF embeds or single-screen apps)
      if (scrollHeight <= 20) {
        this.state.scrollPercent = 0;
      } else {
        const rawPercent = (scrollTop / scrollHeight) * 100;
        this.state.scrollPercent = Math.min(100, Math.max(0, Math.round(rawPercent)));
      }
    }
    this.resetIdleTimer();
    this.notify();
  }

  private initPdfTracking(): void {
    const syncPdfState = () => {
      // Check PDF.js viewer DOM (Firefox built-in viewer / web PDF.js)
      const pageInput = document.querySelector<HTMLInputElement>('input#pageNumber');
      const numPagesEl = document.querySelector('#numPages');
      if (pageInput) {
        const page = parseInt(pageInput.value, 10);
        const totalMatch = numPagesEl?.textContent?.match(/(\d+)/);
        const total = totalMatch ? parseInt(totalMatch[1], 10) : this.state.totalPages;
        if (page > 0) this.state.pageNumber = page;
        if (total > 0) this.state.totalPages = total;
        if (this.state.totalPages > 0) {
          this.state.scrollPercent = Math.min(100, Math.round((this.state.pageNumber / this.state.totalPages) * 100));
        }
        this.notify();
        return;
      }

      // Fallback: #page=N hash parameter
      const hashPage = window.location.hash.match(/page=(\d+)/i);
      if (hashPage) {
        const page = parseInt(hashPage[1], 10);
        if (page > 0 && page !== this.state.pageNumber) {
          this.state.pageNumber = page;
          this.notify();
        }
      }
    };

    this.pdfHashListener = syncPdfState;
    syncPdfState();
    window.addEventListener('hashchange', this.pdfHashListener);
  }

  private initVideoTracking(): void {
    const attachToVideos = () => {
      const videos = document.querySelectorAll('video');
      videos.forEach((video) => {
        if (this.observedVideos.has(video)) return;
        this.observedVideos.add(video);
        this.videos.push(video);

        const updateVideoState = () => {
          this.state.currentTime = video.currentTime || 0;
          this.state.duration = Number.isFinite(video.duration) ? video.duration : 0;
          this.notify();
        };

        ['timeupdate', 'play', 'pause', 'seeking', 'seeked', 'loadedmetadata'].forEach((evt) => {
          video.addEventListener(evt, updateVideoState);
          this.videoListeners.push({ element: video, event: evt, fn: updateVideoState });
        });

        updateVideoState();
      });
    };

    attachToVideos();
    if (typeof MutationObserver !== 'undefined' && document.body) {
      this.videoMutationObserver = new MutationObserver(() => attachToVideos());
      this.videoMutationObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  private initIdleTracking(): void {
    const activityEvents = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    this.idleListener = () => {
      if (this.state.isIdle) {
        this.state.isIdle = false;
        this.notify();
      }
      this.resetIdleTimer();
    };

    activityEvents.forEach((evt) => window.addEventListener(evt, this.idleListener!, { passive: true }));
    this.resetIdleTimer();
  }

  private resetIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.state.isIdle = true;
      this.notify();
    }, this.idleTimeoutMs);
  }

  public stop(): void {
    if (this.scrollListener) {
      window.removeEventListener('scroll', this.scrollListener);
      if (this.scrollContainerEl) {
        this.scrollContainerEl.removeEventListener('scroll', this.scrollListener);
        this.scrollContainerEl = null;
      }
    }
    if (this.idleListener) {
      ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach((evt) => {
        window.removeEventListener(evt, this.idleListener!);
      });
      this.idleListener = null;
    }
    if (this.pdfHashListener) {
      window.removeEventListener('hashchange', this.pdfHashListener);
      this.pdfHashListener = null;
    }
    if (this.videoMutationObserver) {
      this.videoMutationObserver.disconnect();
      this.videoMutationObserver = null;
    }
    this.videoListeners.forEach(({ element, event, fn }) => {
      element.removeEventListener(event, fn);
    });
    this.videoListeners = [];
    this.videos = [];
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.activeTimeInterval) {
      clearInterval(this.activeTimeInterval);
    }
  }
}
