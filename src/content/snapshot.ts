import { ExtractedLearningData } from '../parsers/types';

/**
 * When an SPA navigation is noticed, the DOM (and on YouTube the reused <video>
 * element) already belongs to the next page. A final save for the previous URL
 * must therefore take its identity — title, channel, thumbnail, metadata — from
 * the last parse made while that page was still showing, and only its progress
 * from the last observer state recorded before the URL changed.
 */
export function pinToPreviousPage(
  fresh: ExtractedLearningData,
  previous: ExtractedLearningData
): ExtractedLearningData {
  let estimatedRemainingMinutes = fresh.estimatedRemainingMinutes;

  // Reading-time estimates come from the page's word count, which is now the
  // next page's. Rescale the previous page's own estimate instead.
  // Video estimates come from the recorded duration and are already correct.
  if (previous.type !== 'watching') {
    const prevLeft = 100 - previous.completionPercent;
    const nowLeft = 100 - fresh.completionPercent;
    estimatedRemainingMinutes =
      prevLeft > 0 ? Math.max(0, Math.round((previous.estimatedRemainingMinutes * nowLeft) / prevLeft)) : 0;
  }

  return {
    ...fresh,
    url: previous.url,
    title: previous.title,
    subtitle: previous.subtitle,
    thumbnail: previous.thumbnail,
    type: previous.type,
    source: previous.source,
    favicon: previous.favicon,
    tags: previous.tags,
    metadata: previous.metadata,
    estimatedRemainingMinutes
  };
}
