import { LearningStore } from '../storage/learning-store';
import { StatsStore, finishCategory } from '../storage/stats-store';
import { SettingsStore } from '../storage/settings-store';
import { LearningObject } from '../types/learning-object';
import { UserSettings } from '../types/settings';
import { SourceType } from '../types/enums';
import { getParserForUrl } from '../parsers/registry';
import { isSessionCompleted, meetsEngagementThreshold } from '../content/detector';
import { safeUrlId } from '../utils/resume';
import { canonicalUrl } from '../utils/url';
import { AlarmManager } from './alarm-manager';

const COOLDOWNS_KEY = 'continue_later_url_cooldowns';
const ACTIVE_SESSIONS_KEY = 'continue_later_active_tab_sessions';
const COOLDOWN_MS = 30 * 60 * 1000; // 30-minute cooldown window
/** Active seconds on a resumed item before the resume counts as a recovery. */
export const RECOVERY_MIN_ACTIVE_SECONDS = 30;
/** One recovery reward per item per day, however often it is resumed. */
export const RECOVERY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

interface TabSessionEntry {
  url: string;
  startTime: number;
  lastItem?: LearningObject;
  isEngaged: boolean;
  /** Content-script session the active-time counter below belongs to. */
  sessionId?: string;
  /** Active seconds already credited to the item for that session. */
  creditedActiveSeconds?: number;
}

/**
 * The content script reports a running total of active seconds per session.
 * Credit only the part not yet added to the item. A new session, or the same
 * session moving to another URL, starts counting from zero.
 */
export function activeSecondsDelta(
  prev: Pick<TabSessionEntry, 'sessionId' | 'creditedActiveSeconds' | 'url'> | undefined,
  sessionId: string | undefined,
  url: string,
  reportedActiveSeconds: number
): number {
  const reported = Math.max(0, Math.floor(reportedActiveSeconds || 0));
  if (!prev || !sessionId || prev.sessionId !== sessionId || prev.url !== url) return reported;
  return Math.max(0, reported - (prev.creditedActiveSeconds || 0));
}

function getConfiguredThreshold(source: SourceType, settings: UserSettings): number | undefined {
  const t = settings.thresholds;
  if (!t) return undefined;
  if (source === 'youtube') return t.youtube;
  if (source === 'github') return t.github;
  if (source === 'pdf') return t.pdf;
  if (source === 'google-docs') return t.doc;
  if (source === 'substack' || source === 'medium' || source === 'devto' || source === 'hashnode' || source === 'wikipedia') {
    return t.article;
  }
  return t.default;
}

/**
 * Status after a progress report. Finishing is permanent (re-opening a finished
 * article at the top must not un-finish it or award the finish twice), and a
 * pending reminder or a dismissal survives further visits.
 */
export function nextStatus(
  previous: LearningObject['status'] | undefined,
  reachedThreshold: boolean
): LearningObject['status'] {
  if (previous === 'completed' || previous === 'archived') return previous;
  if (reachedThreshold) return 'completed';
  // 'active' = resumed and open right now; it returns to 'unfinished' when the tab closes.
  if (previous === 'snoozed' || previous === 'dismissed' || previous === 'active') return previous;
  return 'unfinished';
}

export class TabTracker {
  private activeTabSessions: Map<number, TabSessionEntry> = new Map();
  // Every handler does read-modify-write on sessions, cooldowns, items and stats:
  // run them one at a time so concurrent messages from several tabs can't interleave.
  private queue: Promise<unknown> = Promise.resolve();

  private serialized<T>(op: () => Promise<T>): Promise<T> {
    const next = this.queue.then(op, op);
    this.queue = next.catch(() => {});
    return next;
  }

  private async getSessionEntry(tabId: number): Promise<TabSessionEntry | undefined> {
    const map = await this.getSessionMap();
    return map[String(tabId)] || this.activeTabSessions.get(tabId);
  }

  private async getSessionMap(): Promise<Record<string, TabSessionEntry>> {
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      return new Promise((resolve) => {
        chrome.storage.session.get([ACTIVE_SESSIONS_KEY], (res) => {
          resolve(res[ACTIVE_SESSIONS_KEY] || {});
        });
      });
    }
    return Object.fromEntries(this.activeTabSessions.entries());
  }

  private async saveSessionEntry(tabId: number, entry: TabSessionEntry): Promise<void> {
    this.activeTabSessions.set(tabId, entry);
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      const map = await this.getSessionMap();
      map[String(tabId)] = entry;
      return new Promise((resolve) => {
        chrome.storage.session.set({ [ACTIVE_SESSIONS_KEY]: map }, () => resolve());
      });
    }
  }

  private async popSessionEntry(tabId: number): Promise<TabSessionEntry | undefined> {
    const mem = this.activeTabSessions.get(tabId);
    this.activeTabSessions.delete(tabId);
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      const map = await this.getSessionMap();
      const entry = map[String(tabId)] || mem;
      if (map[String(tabId)]) {
        delete map[String(tabId)];
        await new Promise<void>((resolve) => {
          chrome.storage.session.set({ [ACTIVE_SESSIONS_KEY]: map }, () => resolve());
        });
      }
      return entry;
    }
    return mem;
  }

  private async getCooldowns(): Promise<Record<string, number>> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get([COOLDOWNS_KEY], (res) => {
          resolve(res[COOLDOWNS_KEY] || {});
        });
      });
    }
    const raw = localStorage.getItem(COOLDOWNS_KEY);
    return raw ? JSON.parse(raw) : {};
  }

  private async saveCooldowns(cooldowns: Record<string, number>): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      return new Promise((resolve) => {
        chrome.storage.local.set({ [COOLDOWNS_KEY]: cooldowns }, () => resolve());
      });
    }
    localStorage.setItem(COOLDOWNS_KEY, JSON.stringify(cooldowns));
  }

  public handleProgressUpdate(tabId: number, updateData: any, isFinal: boolean): Promise<void> {
    return this.serialized(() => this.processProgressUpdate(tabId, updateData, isFinal));
  }

  public handleTabRemoved(tabId: number): Promise<void> {
    return this.serialized(() => this.processTabRemoved(tabId));
  }

  private async processProgressUpdate(
    tabId: number,
    updateData: any,
    _isFinal: boolean
  ): Promise<void> {
    if (!updateData || !updateData.data || !updateData.data.url) return;

    const data = { ...updateData.data, url: canonicalUrl(updateData.data.url) };
    const parser = getParserForUrl(data.url);
    const timeSpent = updateData.timeSpent || updateData.data.timeSpent || 0;
    const progress = data.completionPercent || 0;
    const isManual = !!updateData.isManual;

    const isEngaged = isManual || meetsEngagementThreshold(timeSpent, progress);
    const [existing, settings, prevSession] = await Promise.all([
      LearningStore.getByUrl(data.url),
      SettingsStore.get(),
      tabId ? this.getSessionEntry(tabId) : Promise.resolve(undefined)
    ]);
    const sessionId: string | undefined = updateData.sessionId;
    const activeDelta = activeSecondsDelta(prevSession, sessionId, data.url, timeSpent);
    const creditedBefore =
      prevSession && sessionId && prevSession.sessionId === sessionId && prevSession.url === data.url
        ? prevSession.creditedActiveSeconds || 0
        : 0;

    // Discard silently if below engagement threshold and not already saved
    if (!isEngaged && !existing) {
      return;
    }

    const itemId = safeUrlId(data.url);
    const now = Date.now();
    const firstSeen = existing ? existing.firstSeen : now;
    const customThreshold = getConfiguredThreshold(parser.name, settings);
    const status = nextStatus(existing?.status, isSessionCompleted(data.completionPercent, parser, customThreshold));
    const earnsRecovery =
      existing?.status === 'active' &&
      timeSpent >= RECOVERY_MIN_ACTIVE_SECONDS &&
      (!existing.lastRecoveredAt || now - existing.lastRecoveredAt >= RECOVERY_COOLDOWN_MS);

    const learningItem: LearningObject = {
      id: existing ? existing.id : itemId,
      type: data.type,
      title: data.title,
      subtitle: data.subtitle,
      url: data.url,
      thumbnail: data.thumbnail || (existing ? existing.thumbnail : ''),
      resumePoint: data.resumePoint,
      completionPercent: data.completionPercent,
      estimatedRemainingMinutes: data.estimatedRemainingMinutes,
      firstSeen,
      lastSeen: now,
      source: data.source,
      tags: data.tags || [],
      favicon: data.favicon,
      readingProgress: data.type !== 'watching' ? data.completionPercent : 0,
      watchProgress: data.type === 'watching' ? data.completionPercent : 0,
      status,
      metadata: data.metadata || {},
      // A finished item has no pending reminder.
      scheduledTime: status === 'completed' ? undefined : existing?.scheduledTime,
      activeSeconds: (existing?.activeSeconds || 0) + activeDelta,
      lastRecoveredAt: earnsRecovery ? now : existing?.lastRecoveredAt,
      schemaVersion: 2
    };

    await LearningStore.save(learningItem);

    if (tabId) {
      await this.saveSessionEntry(tabId, {
        url: data.url,
        startTime: firstSeen,
        lastItem: learningItem,
        isEngaged,
        sessionId,
        creditedActiveSeconds: creditedBefore + activeDelta
      });
    }

    if (activeDelta > 0) {
      await StatsStore.addActiveTime(activeDelta);
    }

    if (earnsRecovery) {
      await StatsStore.recordActivity('recover', 0, data.tags?.[0] || '');
    }

    // Deduplicate "start" activity recording with a persistent 30-minute cooldown
    if (isEngaged) {
      const cooldowns = await this.getCooldowns();
      const lastStart = cooldowns[data.url];
      if (!lastStart || now - lastStart > COOLDOWN_MS) {
        cooldowns[data.url] = now;
        await this.saveCooldowns(cooldowns);
        await StatsStore.recordActivity('start', 0, data.tags?.[0] || '');
      }
    }

    // Record statistics if newly completed
    if (status === 'completed' && existing?.status !== 'completed' && existing?.status !== 'archived') {
      if (existing?.scheduledTime) await AlarmManager.clearAlarm(existing.id);
      await StatsStore.recordActivity('finish', 0, data.tags?.[0] || '', {
        category: finishCategory(data.type, data.source)
      });
    }
  }

  private async processTabRemoved(tabId: number): Promise<void> {
    const session = await this.popSessionEntry(tabId);
    if (!session) return;
    const item = await LearningStore.getByUrl(session.url);
    if (!item) return;

    // A resumed item is no longer "in progress" once its tab is gone.
    if (item.status === 'active') {
      await LearningStore.updateStatus(item.id, 'unfinished');
    }
    // Only record abandon if the user actively engaged and left it unfinished
    if (session.isEngaged && (item.status === 'unfinished' || item.status === 'active')) {
      await StatsStore.recordActivity('abandon', 0, item.tags?.[0] || '');
    }
  }

  /** Run any other read-modify-write of items or stats in the same queue as progress updates. */
  public runExclusive<T>(op: () => Promise<T>): Promise<T> {
    return this.serialized(op);
  }
}
