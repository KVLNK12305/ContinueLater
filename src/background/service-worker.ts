import { TabTracker } from './tab-tracker';
import { NotificationManager } from './notification-manager';
import { LearningStore } from '../storage/learning-store';
import { SettingsStore } from '../storage/settings-store';
import { migrateStorageIfNeeded } from '../storage/migration';
import { createCommandHandler, Command } from './commands';
import { safeUrlId } from '../utils/resume';
import { canonicalUrl } from '../utils/url';
import { getParserForUrl } from '../parsers/registry';

const tracker = new TabTracker();

async function refreshDynamicScripts() {
  const settings = await SettingsStore.get();
  if (settings.captureOnAnySite) {
    const manifest = chrome.runtime.getManifest();
    const jsFile = manifest.content_scripts?.[0]?.js?.[0];
    if (jsFile) {
      try {
        await chrome.scripting.unregisterContentScripts({ ids: ['generic-capture'] }).catch(() => {});
        await chrome.scripting.registerContentScripts([{
          id: 'generic-capture',
          js: [jsFile],
          matches: ['http://*/*', 'https://*/*'],
          excludeMatches: manifest.content_scripts?.[0]?.matches || [],
          runAt: 'document_idle'
        }]);
        console.log('[SW] Dynamic content script registered.');
      } catch (err) {
        console.error('[SW] Failed to register dynamic content script:', err);
      }
    }
  } else {
    try {
      await chrome.scripting.unregisterContentScripts({ ids: ['generic-capture'] }).catch(() => {});
      console.log('[SW] Dynamic content script unregistered.');
    } catch (err) {
      console.error('[SW] Failed to unregister dynamic content script:', err);
    }
  }
}

async function runStartupJobs() {
  // Queued before any message can arrive, so migrations finish before the first progress report is handled.
  await tracker.runExclusive(async () => {
    await migrateStorageIfNeeded();
    const settings = await SettingsStore.get();
    if (settings.enableAutoArchive !== false && settings.autoArchiveDays > 0) {
      await LearningStore.archiveOldCompletedItems(settings.autoArchiveDays);
    }
  });
  await refreshDynamicScripts();
}

const handleCommand = createCommandHandler(tracker);

/** Commands change or delete data: accept them only from our own pages (popup, side panel), never from a tab. */
function isExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  return sender.id === chrome.runtime.id && !sender.tab;
}

function createContextMenu() {
  if (!chrome.contextMenus) return;
  // Menus persist across updates; creating the same id twice raises an error.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'save-continue-later',
      title: 'Save to ContinueLater',
      contexts: ['page', 'link', 'selection']
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  createContextMenu();
});

// A new browser session: no tab from the last one is open, so nothing is "in progress" any more.
chrome.runtime.onStartup?.addListener(() => {
  tracker.runExclusive(async () => {
    const items = await LearningStore.getAll();
    for (const item of items) {
      if (item.status === 'active') await LearningStore.updateStatus(item.id, 'unfinished');
    }
  });
});

// Runs every time the worker starts, including right after install or update.
runStartupJobs();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message?.type) {
    case 'LEARNING_PROGRESS_UPDATE': {
      const tabId = sender.tab?.id || 0;
      tracker.handleProgressUpdate(tabId, message, message.isFinal).then(
        () => sendResponse({ status: 'ok' }),
        () => sendResponse({ status: 'error' })
      );
      return true;
    }
    case 'COMMAND': {
      if (!isExtensionPage(sender)) {
        sendResponse({ ok: false, error: 'Not allowed from a web page.' });
        return false;
      }
      handleCommand(message.command as Command).then(sendResponse);
      return true;
    }
    case 'REFRESH_DYNAMIC_SCRIPTS': {
      if (!isExtensionPage(sender)) return false;
      refreshDynamicScripts().then(() => sendResponse({ status: 'ok' }));
      return true;
    }
    case 'GET_SESSION_RESUME_INFO': {
      LearningStore.getByUrl(String(message.url || '')).then((item) => {
        const resumable = item && item.status !== 'completed' && item.status !== 'archived';
        sendResponse({ item: resumable ? item : null });
      });
      return true;
    }
    case 'CAPTURE_CURRENT_TAB': {
      if (!isExtensionPage(sender)) return false;
      chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        const activeTab = tabs[0];
        if (!activeTab) {
          sendResponse({ status: 'error', message: 'No active tab found' });
          return;
        }
        saveTabSafely(activeTab).then((saved) => {
          sendResponse(saved ? { status: 'ok' } : { status: 'error', message: 'This page cannot be saved.' });
        });
      });
      return true;
    }
    default:
      // Not ours: don't hold the sender's reply channel open.
      return false;
  }
});

// Content scripts can't see the page's own history.pushState calls; tell them when the URL changes.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url && /^https?:/i.test(changeInfo.url)) {
    chrome.tabs.sendMessage(tabId, { type: 'URL_CHANGED', url: changeInfo.url }).catch(() => {
      // No content script in this tab
    });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tracker.handleTabRemoved(tabId);
});

// Smart reminders
chrome.alarms.onAlarm.addListener((alarm) => {
  if (!alarm.name.startsWith('reminder_')) return;
  const itemId = alarm.name.slice('reminder_'.length);
  tracker.runExclusive(async () => {
    const [item, settings] = await Promise.all([LearningStore.getById(itemId), SettingsStore.get()]);
    if (!item || item.status !== 'snoozed') return;
    // The reminder has been delivered: it is no longer pending.
    await LearningStore.updateStatus(item.id, 'unfinished');
    if (settings.enableNotifications !== false) {
      await NotificationManager.showUnfinishedNotification(item);
    }
  });
});

chrome.notifications.onButtonClicked.addListener((notificationId, buttonIndex) => {
  NotificationManager.handleNotificationButtonClicked(notificationId, buttonIndex, handleCommand);
});

chrome.notifications.onClicked.addListener((notificationId) => {
  NotificationManager.handleNotificationClicked(notificationId, handleCommand);
});

/** Save a tab on explicit user request. Returns false if nothing could be saved. */
async function saveTabSafely(tab: chrome.tabs.Tab): Promise<boolean> {
  if (!tab.id || !tab.url || !/^(https?|file):/i.test(tab.url)) return false;

  // Preferred: the content script reports full parser data through the tracker.
  const response = await chrome.tabs.sendMessage(tab.id, { type: 'MANUAL_CAPTURE_REQUEST' }).catch(() => null);
  if (response?.status === 'ok') return true;

  const tabUrl = tab.url;
  const tabId = tab.id;
  try {
    const parser = getParserForUrl(tabUrl);
    const hostname = new URL(tabUrl).hostname.replace(/^www\./, '');
    let title = tab.title || 'Learning Webpage';
    let scrollPercent = 0;
    let estimatedRemainingMinutes = 10;
    let thumbnail = '';

    // No content script on this site: take a one-off snapshot via activeTab + scripting.
    if (chrome.scripting?.executeScript && /^https?:/i.test(tabUrl)) {
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => {
            const docEl = document.documentElement;
            const body = document.body;
            const scrollTop = window.pageYOffset || docEl?.scrollTop || body?.scrollTop || 0;
            const scrollHeight = Math.max(docEl?.scrollHeight || 0, body?.scrollHeight || 0) - window.innerHeight;
            const pct = scrollHeight > 20 ? Math.min(100, Math.max(0, Math.round((scrollTop / scrollHeight) * 100))) : 0;
            const words = (body?.textContent || '').trim().split(/\s+/).filter(Boolean).length;
            const totalMins = Math.max(1, Math.ceil(words / 225));
            const remMins = Math.max(0, Math.ceil(totalMins * (1 - pct / 100)));
            const ogImg = document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
            const h1 = document.querySelector('h1')?.textContent?.trim() || '';
            return { pct, remMins, ogImg, h1 };
          }
        });
        const snap = results?.[0]?.result;
        if (snap) {
          scrollPercent = snap.pct;
          estimatedRemainingMinutes = snap.remMins || 5;
          thumbnail = /^https?:\/\//i.test(snap.ogImg) ? snap.ogImg : '';
          if (snap.h1 && title === 'Learning Webpage') title = snap.h1;
        }
      } catch {
        // Restricted tab (chrome://, about:, PDF viewer) - use tab metadata
      }
    }

    const url = canonicalUrl(tabUrl);
    await tracker.runExclusive(async () => {
      const existing = await LearningStore.getByUrl(url);
      const isVideo = parser.name === 'youtube';
      await LearningStore.save({
        // Saving again updates the snapshot; it must not reset history or un-finish the item.
        ...(existing || {}),
        id: existing?.id || safeUrlId(url),
        type: isVideo ? 'watching' : 'reading',
        title,
        subtitle: hostname,
        url,
        thumbnail: thumbnail || existing?.thumbnail || '',
        resumePoint: { ...(existing?.resumePoint || {}), scrollPercent },
        completionPercent: Math.max(scrollPercent, existing?.completionPercent || 0),
        estimatedRemainingMinutes,
        firstSeen: existing?.firstSeen || Date.now(),
        lastSeen: Date.now(),
        source: parser.name,
        tags: existing?.tags?.length ? existing.tags : [hostname, 'Learning'].filter(Boolean),
        favicon: tab.favIconUrl || existing?.favicon || '',
        readingProgress: isVideo ? 0 : scrollPercent,
        watchProgress: isVideo ? scrollPercent : 0,
        status: existing && existing.status !== 'dismissed' ? existing.status : 'unfinished',
        metadata: { ...(existing?.metadata || {}), headline: title },
        schemaVersion: 2
      });
    });
    return true;
  } catch (err) {
    console.error('[SW] Failed to save tab safely:', err);
    return false;
  }
}

// Handle Context Menu click
chrome.contextMenus?.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'save-continue-later' && tab) {
    saveTabSafely(tab);
  }
});

// Handle Keyboard Shortcuts (Ctrl+Shift+L)
chrome.commands?.onCommand.addListener((command) => {
  if (command === 'open-dashboard') {
    try {
      if (typeof chrome.action?.openPopup === 'function') {
        chrome.action.openPopup().catch(() => {});
      }
    } catch {
      // openPopup requires Chrome 99+ or user interaction in some browser engines
    }
  }
});
