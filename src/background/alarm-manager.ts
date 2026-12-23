import { ScheduleOption } from '../types/enums';
import { calculateScheduleTimestamp } from '../utils/time';
import { LearningStore } from '../storage/learning-store';

export const reminderAlarmName = (itemId: string) => `reminder_${itemId}`;

/** Earliest a reminder may fire; anything sooner is a mistake (e.g. a past custom date). */
const MIN_LEAD_MS = 30 * 1000;

export class AlarmManager {
  /**
   * Schedule (or with 'never', clear) the reminder for an item.
   * Returns the time it will fire, or throws if the time is missing or not in the future.
   */
  public static async scheduleReminder(itemId: string, schedule: ScheduleOption, customDate?: Date): Promise<number | undefined> {
    if (schedule === 'never') {
      await this.cancelReminder(itemId);
      return undefined;
    }

    const timestamp = calculateScheduleTimestamp(schedule, customDate);
    if (!timestamp || Number.isNaN(timestamp)) {
      throw new Error('Pick a date and time for the reminder.');
    }
    if (timestamp < Date.now() + MIN_LEAD_MS) {
      throw new Error('Pick a time in the future.');
    }

    if (typeof chrome !== 'undefined' && chrome.alarms) {
      await chrome.alarms.clear(reminderAlarmName(itemId));
      // `when` fires at the exact time; delayInMinutes rounded to whole minutes.
      await chrome.alarms.create(reminderAlarmName(itemId), { when: timestamp });
    }

    await LearningStore.updateStatus(itemId, 'snoozed', timestamp);
    return timestamp;
  }

  /** Clear the alarm and return the item to 'unfinished'. */
  public static async cancelReminder(itemId: string): Promise<void> {
    await this.clearAlarm(itemId);
    await LearningStore.updateStatus(itemId, 'unfinished', undefined);
  }

  /** Clear the alarm only, leaving the item's status alone. */
  public static async clearAlarm(itemId: string): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.alarms) {
      await chrome.alarms.clear(reminderAlarmName(itemId));
    }
  }

  public static async clearAllReminderAlarms(): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.alarms?.getAll) return;
    const alarms = await chrome.alarms.getAll();
    await Promise.all(alarms.filter((a) => a.name.startsWith('reminder_')).map((a) => chrome.alarms.clear(a.name)));
  }
}
