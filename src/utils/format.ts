import { LearningObject } from '../types/learning-object';
import { SourceType } from '../types/enums';

/** 683 → "11:23", 3723 → "1:02:03" */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * Where the user stopped, in the item's own units: a video timestamp,
 * a PDF page, or a scroll percentage.
 */
export function resumePointLabel(item: Pick<LearningObject, 'source' | 'resumePoint' | 'completionPercent' | 'metadata'>): string {
  const rp = item.resumePoint || {};
  if (item.source === 'youtube' && rp.timestamp) {
    const duration = item.metadata?.duration;
    return duration ? `${formatClock(rp.timestamp)} / ${formatClock(duration)}` : formatClock(rp.timestamp);
  }
  if (item.source === 'pdf' && rp.pageNumber) {
    const total = item.metadata?.totalPages;
    return total ? `p. ${rp.pageNumber} / ${total}` : `p. ${rp.pageNumber}`;
  }
  return `${Math.round(item.completionPercent || 0)}%`;
}

/** 7 → "7 min left", 95 → "1 h 35 min left", 0 → "Almost done" */
export function timeLeftLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes || 0));
  if (m === 0) return 'Almost done';
  if (m < 60) return `${m} min left`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min left` : `${h} h left`;
}

/** 47 → "47 min", 95 → "1 h 35 min" */
export function durationLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes || 0));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

const SOURCE_LABELS: Record<SourceType, string> = {
  youtube: 'YouTube',
  'google-search': 'Google Search',
  substack: 'Substack',
  medium: 'Medium',
  github: 'GitHub',
  devto: 'DEV',
  hashnode: 'Hashnode',
  wikipedia: 'Wikipedia',
  'google-docs': 'Google Docs',
  pdf: 'PDF',
  generic: 'Web'
};

export function sourceLabel(source: SourceType): string {
  return SOURCE_LABELS[source] || 'Web';
}

/** A reminder time relative to now: "Today, 7:00 PM", "Tomorrow, 9:00 AM", "Sat, 10:00 AM", "Jan 4, 9:00 AM" */
export function reminderLabel(timestamp: number, now = new Date()): string {
  const d = new Date(timestamp);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(d) - startOfDay(now)) / 86400000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  if (days > 1 && days < 7) return `${d.toLocaleDateString(undefined, { weekday: 'short' })}, ${time}`;
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
}
