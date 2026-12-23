import { LearningObject } from '../types/learning-object';
import { formatRemainingTime } from '../utils/time';
import type { Command, CommandResult } from './commands';

export class NotificationManager {
  public static async showUnfinishedNotification(item: LearningObject): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.notifications) return;

    const notificationId = `notify_${item.id}`;
    const remainingStr = formatRemainingTime(item.estimatedRemainingMinutes);

    // Chrome notifications require an extension package path for iconUrl. Remote URLs are rejected.
    const iconUrl = 'icons/icon128.png';
    const isFirefox = typeof navigator !== 'undefined' && /firefox|fxios/i.test(navigator.userAgent);

    const options = isFirefox
      ? {
          type: 'basic' as const,
          iconUrl,
          title: 'You never finished',
          message: `${item.title}\n${remainingStr} · Click to resume`
        }
      : {
          type: 'basic' as const,
          iconUrl,
          title: 'You never finished',
          message: `${item.title}\n${remainingStr}`,
          contextMessage: item.subtitle || 'ContinueLater Learning Continuity',
          buttons: [
            { title: 'Resume' },
            { title: 'Snooze 1hr' }
          ],
          priority: 2
        };

    await chrome.notifications.create(notificationId, options);
  }

  public static handleNotificationButtonClicked(
    notificationId: string,
    buttonIndex: number,
    run: (cmd: Command) => Promise<CommandResult>
  ): void {
    const itemId = itemIdFromNotification(notificationId);
    if (!itemId) return;
    const cmd: Command =
      buttonIndex === 0 ? { type: 'RESUME_ITEM', id: itemId } : { type: 'SNOOZE_ITEM', id: itemId, minutes: 60 };
    run(cmd).finally(() => chrome.notifications.clear(notificationId));
  }

  public static handleNotificationClicked(
    notificationId: string,
    run: (cmd: Command) => Promise<CommandResult>
  ): void {
    const itemId = itemIdFromNotification(notificationId);
    if (!itemId) return;
    run({ type: 'RESUME_ITEM', id: itemId }).finally(() => chrome.notifications.clear(notificationId));
  }
}

function itemIdFromNotification(notificationId: string): string | null {
  return notificationId.startsWith('notify_') ? notificationId.slice('notify_'.length) : null;
}
