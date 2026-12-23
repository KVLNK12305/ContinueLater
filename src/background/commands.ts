/**
 * Every change to items or stats requested by the popup, side panel or a
 * notification goes through here and runs in the background, in the same
 * queue as progress reports. Extension pages never write storage themselves:
 * two contexts doing read-modify-write on the same key lose each other's
 * changes, and the popup is killed as soon as it opens a tab.
 */
import { LearningObject } from '../types/learning-object';
import { LearningStatus, LearningType, ScheduleOption, SourceType } from '../types/enums';
import { LearningStore } from '../storage/learning-store';
import { StatsStore, finishCategory } from '../storage/stats-store';
import { AlarmManager, reminderAlarmName } from './alarm-manager';
import { TabTracker } from './tab-tracker';
import { buildResumeUrl, safeUrlId } from '../utils/resume';
import { canonicalUrl } from '../utils/url';

export type Command =
  | { type: 'RESUME_ITEM'; id: string }
  | { type: 'COMPLETE_ITEM'; id: string }
  | { type: 'DELETE_ITEM'; id: string }
  | { type: 'SCHEDULE_REMINDER'; id: string; option: ScheduleOption; customTime?: number }
  | { type: 'SNOOZE_ITEM'; id: string; minutes: number }
  | { type: 'DISMISS_ITEM'; id: string }
  | { type: 'REQUEUE_ITEM'; id: string }
  | { type: 'RESTORE_ITEM'; item: unknown }
  | { type: 'IMPORT_ITEMS'; items: unknown }
  | { type: 'CLEAR_ALL_ITEMS' };

export type CommandResult =
  | { ok: true; scheduledTime?: number; imported?: number; skipped?: number }
  | { ok: false; error: string };

export interface CommandDeps {
  openTab: (url: string) => Promise<void> | void;
}

const defaultDeps: CommandDeps = {
  openTab: async (url) => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) await chrome.tabs.create({ url });
    else if (typeof window !== 'undefined') window.open(url, '_blank');
  }
};

const fail = (error: string): CommandResult => ({ ok: false, error });

export function createCommandHandler(tracker: TabTracker, deps: CommandDeps = defaultDeps) {
  return function handleCommand(cmd: Command): Promise<CommandResult> {
    return tracker.runExclusive(async () => {
      try {
        return await run(cmd, deps);
      } catch (e) {
        return fail(e instanceof Error ? e.message : String(e));
      }
    });
  };
}

async function run(cmd: Command, deps: CommandDeps): Promise<CommandResult> {
  switch (cmd?.type) {
    case 'RESUME_ITEM': {
      const item = await LearningStore.getById(cmd.id);
      if (!item) return fail('That session no longer exists.');
      if (item.status !== 'completed' && item.status !== 'archived') {
        // Resuming replaces any pending reminder. Recovery XP is earned later,
        // by the tracker, once the user actually spends time on the page.
        await AlarmManager.clearAlarm(item.id);
        await LearningStore.updateStatus(item.id, 'active');
      }
      await deps.openTab(buildResumeUrl(item));
      return { ok: true };
    }

    case 'COMPLETE_ITEM': {
      const item = await LearningStore.getById(cmd.id);
      if (!item) return fail('That session no longer exists.');
      if (item.status === 'completed' || item.status === 'archived') return { ok: true };
      await AlarmManager.clearAlarm(item.id);
      await LearningStore.updateStatus(item.id, 'completed');
      await StatsStore.recordActivity('finish', 0, item.tags?.[0] || '', {
        category: finishCategory(item.type, item.source)
      });
      return { ok: true };
    }

    case 'DELETE_ITEM': {
      await AlarmManager.clearAlarm(cmd.id);
      if (typeof chrome !== 'undefined' && chrome.notifications?.clear) {
        chrome.notifications.clear(`notify_${cmd.id}`);
      }
      await LearningStore.delete(cmd.id);
      return { ok: true };
    }

    case 'DISMISS_ITEM': {
      // Out of the queue but kept in history; progress reports won't bring it back.
      const item = await LearningStore.getById(cmd.id);
      if (!item) return fail('That session no longer exists.');
      await AlarmManager.clearAlarm(item.id);
      await LearningStore.updateStatus(item.id, 'dismissed', undefined);
      return { ok: true };
    }

    case 'REQUEUE_ITEM': {
      const item = await LearningStore.getById(cmd.id);
      if (!item) return fail('That session no longer exists.');
      if (item.status === 'dismissed' || item.status === 'completed' || item.status === 'archived') {
        await LearningStore.updateStatus(item.id, 'unfinished', undefined);
      }
      return { ok: true };
    }

    case 'RESTORE_ITEM': {
      // Undo: put back a snapshot taken just before a delete or dismiss.
      const clean = sanitizeImportedItem(cmd.item);
      if (!clean) return fail('Nothing to restore.');
      const raw = cmd.item as Record<string, unknown>;
      const restored: LearningObject = {
        ...clean,
        id: typeof raw.id === 'string' && raw.id ? raw.id : clean.id,
        ...(typeof raw.lastRecoveredAt === 'number' ? { lastRecoveredAt: raw.lastRecoveredAt } : {})
      };
      const others = (await LearningStore.getAll()).filter(
        (i) => i.id !== restored.id && canonicalUrl(i.url) !== restored.url
      );
      await LearningStore.replaceAll([...others, restored].sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0)));
      if (restored.status === 'snoozed' && restored.scheduledTime && typeof chrome !== 'undefined' && chrome.alarms) {
        await chrome.alarms.create(reminderAlarmName(restored.id), { when: restored.scheduledTime });
      }
      return { ok: true };
    }

    case 'SCHEDULE_REMINDER': {
      const item = await LearningStore.getById(cmd.id);
      if (!item) return fail('That session no longer exists.');
      const custom = cmd.customTime !== undefined ? new Date(cmd.customTime) : undefined;
      const scheduledTime = await AlarmManager.scheduleReminder(cmd.id, cmd.option, custom);
      return { ok: true, scheduledTime };
    }

    case 'SNOOZE_ITEM': {
      const item = await LearningStore.getById(cmd.id);
      if (!item) return fail('That session no longer exists.');
      const at = new Date(Date.now() + Math.max(1, cmd.minutes) * 60 * 1000);
      const scheduledTime = await AlarmManager.scheduleReminder(cmd.id, 'custom', at);
      return { ok: true, scheduledTime };
    }

    case 'IMPORT_ITEMS': {
      if (!Array.isArray(cmd.items)) return fail('The backup file has no list of sessions.');
      const incoming: LearningObject[] = [];
      let skipped = 0;
      for (const raw of cmd.items) {
        const item = sanitizeImportedItem(raw);
        if (item) incoming.push(item);
        else skipped++;
      }

      const merged = new Map<string, LearningObject>();
      for (const item of await LearningStore.getAll()) merged.set(canonicalUrl(item.url), item);
      for (const item of incoming) {
        const key = item.url;
        const current = merged.get(key);
        // Never let an older backup overwrite newer progress.
        if (!current) merged.set(key, item);
        else if ((item.lastSeen || 0) > (current.lastSeen || 0)) merged.set(key, { ...item, id: current.id });
      }
      const all = [...merged.values()].sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
      await LearningStore.replaceAll(all);
      return { ok: true, imported: incoming.length, skipped };
    }

    case 'CLEAR_ALL_ITEMS': {
      await AlarmManager.clearAllReminderAlarms();
      await LearningStore.clearAll();
      return { ok: true };
    }

    default:
      return fail('Unknown command.');
  }
}

const SOURCES: SourceType[] = ['youtube', 'google-search', 'substack', 'medium', 'github', 'devto', 'hashnode', 'wikipedia', 'google-docs', 'pdf', 'generic'];
const TYPES: LearningType[] = ['watching', 'reading', 'coding', 'research', 'newsletters', 'articles', 'github', 'pdf'];
const STATUSES: LearningStatus[] = ['active', 'unfinished', 'completed', 'dismissed', 'snoozed', 'archived'];

const str = (v: unknown, max = 2000): string => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const imageUrl = (v: unknown): string => {
  const s = str(v, 8000);
  return /^(https?:\/\/|data:image\/)/i.test(s) ? s : '';
};
const oneOf = <T extends string>(v: unknown, allowed: T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;

/** Turn untrusted JSON into a well-formed item, or null if it can't be one. */
export function sanitizeImportedItem(raw: unknown): LearningObject | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;

  const rawUrl = str(r.url);
  // Only web pages and local files: never javascript:, data:, or extension URLs.
  if (!/^(https?|file):\/\//i.test(rawUrl)) return null;
  let url: string;
  try {
    url = canonicalUrl(new URL(rawUrl).toString());
  } catch {
    return null;
  }

  const title = str(r.title, 500).trim();
  if (!title) return null;

  const now = Date.now();
  const lastSeen = num(r.lastSeen, 0, now, now);
  const rp = r.resumePoint && typeof r.resumePoint === 'object' ? r.resumePoint : {};
  const meta = r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata) ? r.metadata : {};
  const completionPercent = Math.round(num(r.completionPercent, 0, 100, 0));
  const status = oneOf(r.status, STATUSES, 'unfinished');
  const scheduledTime = typeof r.scheduledTime === 'number' && r.scheduledTime > now ? r.scheduledTime : undefined;

  return {
    id: safeUrlId(url),
    type: oneOf(r.type, TYPES, 'reading'),
    title,
    subtitle: str(r.subtitle, 500),
    url,
    thumbnail: imageUrl(r.thumbnail),
    resumePoint: {
      ...(typeof rp.scrollPercent === 'number' ? { scrollPercent: num(rp.scrollPercent, 0, 100, 0) } : {}),
      ...(typeof rp.timestamp === 'number' ? { timestamp: Math.floor(num(rp.timestamp, 0, 1e7, 0)) } : {}),
      ...(typeof rp.pageNumber === 'number' ? { pageNumber: Math.floor(num(rp.pageNumber, 1, 1e5, 1)) } : {}),
      ...(typeof rp.query === 'string' ? { query: str(rp.query, 500) } : {})
    },
    completionPercent,
    estimatedRemainingMinutes: Math.round(num(r.estimatedRemainingMinutes, 0, 100000, 0)),
    firstSeen: num(r.firstSeen, 0, lastSeen, lastSeen),
    lastSeen,
    source: oneOf(r.source, SOURCES, 'generic'),
    tags: Array.isArray(r.tags) ? r.tags.filter((t: unknown) => typeof t === 'string').slice(0, 20).map((t: string) => t.slice(0, 100)) : [],
    favicon: imageUrl(r.favicon),
    readingProgress: Math.round(num(r.readingProgress, 0, 100, 0)),
    watchProgress: Math.round(num(r.watchProgress, 0, 100, 0)),
    // A reminder in the past (or without a time) can't be pending any more.
    status: status === 'snoozed' && !scheduledTime ? 'unfinished' : status === 'active' ? 'unfinished' : status,
    scheduledTime: status === 'snoozed' ? scheduledTime : undefined,
    activeSeconds: Math.floor(num(r.activeSeconds, 0, 1e9, 0)),
    metadata: {
      ...(str(meta.headline) && { headline: str(meta.headline, 500) }),
      ...(str(meta.channel) && { channel: str(meta.channel, 200) }),
      ...(str(meta.author) && { author: str(meta.author, 200) }),
      ...(str(meta.publication) && { publication: str(meta.publication, 200) }),
      ...(str(meta.repo) && { repo: str(meta.repo, 200) }),
      ...(str(meta.language) && { language: str(meta.language, 100) }),
      ...(str(meta.searchQuery) && { searchQuery: str(meta.searchQuery, 500) }),
      ...(str(meta.articleTitle) && { articleTitle: str(meta.articleTitle, 500) }),
      ...(str(meta.fileName) && { fileName: str(meta.fileName, 500) }),
      ...(typeof meta.duration === 'number' && { duration: num(meta.duration, 0, 1e7, 0) }),
      ...(typeof meta.totalPages === 'number' && { totalPages: num(meta.totalPages, 0, 1e5, 0) })
    },
    schemaVersion: 2
  };
}

// Used by extension pages when no background is reachable (tests, `vite dev`).
let localHandler: ((cmd: Command) => Promise<CommandResult>) | null = null;
export function getLocalCommandHandler() {
  if (!localHandler) localHandler = createCommandHandler(new TabTracker());
  return localHandler;
}
