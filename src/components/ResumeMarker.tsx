import React from 'react';
import { LearningObject } from '../types/learning-object';
import { resumePointLabel } from '../utils/format';

type MarkerItem = Pick<LearningObject, 'source' | 'resumePoint' | 'completionPercent' | 'metadata'>;

/**
 * The "stopped here" marker: a thin track with a notch where the user left
 * off, and the resume point in the item's own units (11:23 / 18:40, p. 12, 34%).
 */
export const ResumeMarker: React.FC<{ item: MarkerItem; showLabel?: boolean }> = ({ item, showLabel = true }) => {
  const percent = Math.min(100, Math.max(0, Math.round(item.completionPercent || 0)));
  const label = resumePointLabel(item);
  return (
    <span className="marker" style={{ '--p': `${percent}%` } as React.CSSProperties}>
      <span
        className="marker-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`Stopped at ${label}`}
      >
        <span className="marker-fill" />
        <span className="marker-notch" />
      </span>
      {showLabel && <span className="marker-label">{label}</span>}
    </span>
  );
};
