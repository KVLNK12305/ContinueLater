import { LearningStore } from '../storage/learning-store';
import { StatsStore } from '../storage/stats-store';
import { SettingsStore } from '../storage/settings-store';
import { LearningObject } from '../types/learning-object';
import { UserSettings } from '../types/settings';
import { SourceType } from '../types/enums';
import { getParserForUrl } from '../parsers/registry';
import { isSessionCompleted, meetsEngagementThreshold } from '../content/detector';
import { safeUrlId } from '../utils/resume';

const COOLDOWNS_KEY = 'continue_later_url_cooldowns';
const ACTIVE_SESSIONS_KEY = 'continue_later_active_tab_sessions';
const COOLDOWN_MS = 30 * 60 * 1000; // 30-minute cooldown window

interface TabSessionEntry {
  url: string;
  startTime: number;
  lastItem?: LearningObject;
  isEngaged: boolean;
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

export class TabTracker {
  private activeTabSessions: Map<number, TabSessionEntry> = new Map();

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

  public async handleProgressUpdate(
    tabId: number,
    updateData: any,
    _isFinal: boolean
  ): Promise<void> {
    if (!updateData || !updateData.data) return;

    const data = updateData.data;
    const parser = getParserForUrl(data.url);
    const timeSpent = updateData.timeSpent || updateData.data.timeSpent || 0;
    const progress = data.completionPercent || 0;
    const isManual = !!updateData.isManual;

    const isEngaged = isManual || meetsEngagementThreshold(timeSpent, progress);
    const [existing, settings] = await Promise.all([
      LearningStore.getByUrl(data.url),
      SettingsStore.get()
    ]);

    // Discard silently if below engagement threshold and not already saved
    if (!isEngaged && !existing) {
      return;
    }

    const itemId = safeUrlId(data.url);
    const now = Date.now();
    const firstSeen = existing ? existing.firstSeen : now;
    const customThreshold = getConfiguredThreshold(parser.name, settings);
    const status: LearningObject['status'] = isSessionCompleted(data.completionPercent, parser, customThreshold)
      ? 'completed'
      : 'unfinished';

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
      schemaVersion: 2
    };

    await LearningStore.save(learningItem);

    if (tabId) {
      await this.saveSessionEntry(tabId, {
        url: data.url,
        startTime: firstSeen,
        lastItem: learningItem,
        isEngaged
      });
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
    if (status === 'completed' && existing?.status !== 'completed') {
      await StatsStore.recordActivity('finish', data.estimatedRemainingMinutes || 5, data.tags?.[0] || '');
    }
  }

  public async handleTabRemoved(tabId: number): Promise<void> {
    const session = await this.popSessionEntry(tabId);
    // Only record abandon if the user actively engaged before closing
    if (session && session.isEngaged && session.lastItem) {
      if (session.lastItem.status === 'unfinished') {
        await StatsStore.recordActivity('abandon', 0, session.lastItem.tags?.[0] || '');
      }
    }
  }
}
