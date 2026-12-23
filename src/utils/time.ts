import { ScheduleOption } from '../types/enums';

export function formatRemainingTime(minutes: number): string {
  if (minutes <= 0) return 'Almost done';
  if (minutes < 60) return `${minutes} min remaining`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  if (remMinutes === 0) return `${hours} hr remaining`;
  return `${hours}h ${remMinutes}m remaining`;
}

/**
 * Day group for a timestamp, relative to `now`: Today, Yesterday, a weekday
 * name within the last week, then "Earlier this month", then month and year.
 */
export function formatRelativeDate(timestamp: number, now = new Date()): string {
  const date = new Date(timestamp);
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);

  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: 'long' });
  if (date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()) return 'Earlier this month';
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function calculateScheduleTimestamp(option: ScheduleOption, customDate?: Date): number | undefined {
  const now = new Date();

  switch (option) {
    case 'tomorrow': {
      const tomorrow = new Date(now);
      tomorrow.setDate(now.getDate() + 1);
      return tomorrow.getTime();
    }
    case 'after_lunch': {
      const lunch = new Date(now);
      if (now.getHours() >= 14) lunch.setDate(now.getDate() + 1);
      lunch.setHours(14, 0, 0, 0); // 2:00 PM
      return lunch.getTime();
    }
    case 'this_evening': {
      const evening = new Date(now);
      if (now.getHours() >= 19) evening.setDate(now.getDate() + 1);
      evening.setHours(19, 0, 0, 0); // 7:00 PM
      return evening.getTime();
    }
    case 'weekend': {
      const weekend = new Date(now);
      const day = now.getDay();
      const dist = (6 - day + 7) % 7 || 7; // Next Saturday
      weekend.setDate(now.getDate() + dist);
      weekend.setHours(10, 0, 0, 0);
      return weekend.getTime();
    }
    case 'next_monday': {
      const monday = new Date(now);
      const day = now.getDay();
      const dist = (1 - day + 7) % 7 || 7; // Next Monday
      monday.setDate(now.getDate() + dist);
      monday.setHours(9, 0, 0, 0);
      return monday.getTime();
    }
    case 'custom':
      return customDate ? customDate.getTime() : undefined;
    case 'never':
    default:
      return undefined;
  }
}
