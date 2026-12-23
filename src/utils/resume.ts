import { LearningObject } from '../types/learning-object';
import { canonicalUrl } from './url';

/**
 * Builds an enriched resume URL that takes the user directly back
 * to their exact position (e.g. video timestamp or article scroll position).
 */
export function buildResumeUrl(item: LearningObject): string {
  if (!item || !item.url) return '';

  try {
    const parsed = new URL(item.url);

    // 1. YouTube timestamp resumption
    if (item.source === 'youtube' && item.resumePoint?.timestamp && item.resumePoint.timestamp > 0) {
      parsed.searchParams.set('t', `${item.resumePoint.timestamp}s`);
      return parsed.toString();
    }

    // 2. Generic / Web / Article scroll position resumption
    if (item.resumePoint?.scrollPercent && item.resumePoint.scrollPercent > 0) {
      if (!parsed.hash) {
        parsed.hash = `cl-resume=${item.resumePoint.scrollPercent}`;
      }
      return parsed.toString();
    }

    // 3. PDF page resumption
    if (item.source === 'pdf' && item.resumePoint?.pageNumber && item.resumePoint.pageNumber > 1) {
      if (!parsed.hash) {
        parsed.hash = `page=${item.resumePoint.pageNumber}`;
      }
      return parsed.toString();
    }
  } catch {
    // If URL parsing fails, return original
  }

  return item.url;
}

/**
 * Generates a collision-resistant, Unicode-safe persistent ID from any full URL
 * using dual 32-bit hashes (FNV-1a + Murmur-style mix) so same-host URLs never collide.
 */
export function safeUrlId(url: string): string {
  const normalized = canonicalUrl(url) || url;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;

  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;

    h2 = Math.imul(h2 ^ code, 0x85ebca6b) >>> 0;
    h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
  }

  return `item_${h1.toString(36)}_${h2.toString(36)}`;
}

/**
 * Generates a beautiful Markdown summary of unfinished sessions for Notion / Obsidian
 */
export function generateMarkdownDigest(items: LearningObject[]): string {
  const unfinished = items.filter((i) => i.status === 'unfinished' || i.status === 'snoozed' || i.status === 'active');
  const dateStr = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  let md = `# ContinueLater — Learning Continuity Digest\n`;
  md += `*Generated on ${dateStr} · ${unfinished.length} unfinished sessions*\n\n`;

  if (unfinished.length === 0) {
    md += `All caught up! No active unfinished learning sessions.\n`;
    return md;
  }

  md += `| Source | Title | Progress | Est. Remaining | Resume Link |\n`;
  md += `| :--- | :--- | :---: | :---: | :--- |\n`;

  unfinished.forEach((item) => {
    const resumeUrl = buildResumeUrl(item);
    const source = item.source.toUpperCase();
    const cleanTitle = item.title.replace(/\|/g, '-');
    const remaining = item.estimatedRemainingMinutes > 0 ? `${item.estimatedRemainingMinutes} min` : 'Almost done';
    md += `| ${source} | ${cleanTitle} | ${item.completionPercent}% | ${remaining} | [Resume Session](${resumeUrl}) |\n`;
  });

  md += `\n---\n*Never lose your learning flow — Powered by ContinueLater*\n`;
  return md;
}
