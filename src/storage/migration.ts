import { LearningStore } from './learning-store';
import { LearningObject } from '../types/learning-object';
import { canonicalUrl } from '../utils/url';

const SCHEMA_VERSION_KEY = 'continue_later_schema_version';

// v1 migration: Ensure item structure defaults
async function migrateToV1(): Promise<void> {
  const items = await LearningStore.getAll();
  let modified = false;

  for (const item of items) {
    if (!item.status) {
      item.status = 'unfinished';
      modified = true;
    }
    if (!item.firstSeen) {
      item.firstSeen = Date.now();
      modified = true;
    }
    if (!item.tags) {
      item.tags = [];
      modified = true;
    }
    if (item.schemaVersion === undefined) {
      item.schemaVersion = 1;
      modified = true;
    }
  }

  if (modified) {
    // Write directly: LearningStore.save() would stamp lastSeen=now on every item.
    await LearningStore.replaceAll(items);
  }
}

// v2 migration: Placeholder or future settings upgrades
async function migrateToV2(): Promise<void> {
  // Can perform settings validation or items cleanup if necessary
}

const STATUS_RANK: Record<LearningObject['status'], number> = {
  completed: 5,
  archived: 4,
  active: 3,
  snoozed: 2,
  unfinished: 1,
  dismissed: 0
};

/**
 * Merge a group of items that point at the same content into one.
 * The most recently seen item supplies progress; the earliest firstSeen is kept;
 * an item with a pending reminder keeps its id so its alarm still resolves.
 */
export function mergeDuplicateItems(group: LearningObject[]): LearningObject {
  const byRecent = [...group].sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
  const latest = byRecent[0];
  const withReminder = group.find((i) => i.scheduledTime && i.status === 'snoozed');
  const furthest = group.reduce((a, b) => ((b.completionPercent || 0) > (a.completionPercent || 0) ? b : a));
  const status = group.reduce((a, b) => (STATUS_RANK[b.status] > STATUS_RANK[a.status] ? b : a)).status;

  return {
    ...latest,
    id: (withReminder ?? latest).id,
    scheduledTime: withReminder?.scheduledTime ?? latest.scheduledTime,
    status: withReminder && status !== 'completed' && status !== 'archived' ? 'snoozed' : status,
    firstSeen: Math.min(...group.map((i) => i.firstSeen || latest.lastSeen)),
    // Never let a merge move the user backwards.
    resumePoint: furthest.resumePoint,
    completionPercent: furthest.completionPercent,
    estimatedRemainingMinutes: furthest.estimatedRemainingMinutes
  };
}

// v3 migration: canonicalize stored URLs and collapse duplicates created by
// resume links (&t=, #cl-resume=) and tracking parameters.
async function migrateToV3(): Promise<void> {
  const items = await LearningStore.getAll();
  const groups = new Map<string, LearningObject[]>();
  for (const item of items) {
    const key = canonicalUrl(item.url || '') || item.id;
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }

  let changed = false;
  const result: LearningObject[] = [];
  for (const [url, group] of groups) {
    const merged = group.length === 1 ? group[0] : mergeDuplicateItems(group);
    if (group.length > 1 || merged.url !== url) changed = true;
    result.push({ ...merged, url: url || merged.url });
  }

  if (changed) {
    result.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
    await LearningStore.replaceAll(result);
  }
}

const migrations: Array<{ version: number; run: () => Promise<void> }> = [
  { version: 1, run: migrateToV1 },
  { version: 2, run: migrateToV2 },
  { version: 3, run: migrateToV3 }
];

export async function migrateStorageIfNeeded(): Promise<void> {
  let currentVersion = 0;

  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    currentVersion = await new Promise<number>((resolve) => {
      chrome.storage.local.get([SCHEMA_VERSION_KEY], (res) => {
        resolve(res[SCHEMA_VERSION_KEY] !== undefined ? res[SCHEMA_VERSION_KEY] : 0);
      });
    });
  } else {
    const raw = localStorage.getItem(SCHEMA_VERSION_KEY);
    currentVersion = raw ? parseInt(raw, 10) : 0;
  }

  const pendingMigrations = migrations.filter(m => m.version > currentVersion);

  for (const migration of pendingMigrations) {
    console.log(`[Migration] Applying migration to v${migration.version}...`);
    await migration.run();
    currentVersion = migration.version;

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await new Promise<void>((resolve) => {
        chrome.storage.local.set({ [SCHEMA_VERSION_KEY]: currentVersion }, () => resolve());
      });
    } else {
      localStorage.setItem(SCHEMA_VERSION_KEY, currentVersion.toString());
    }
  }
}
