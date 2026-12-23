import React, { useState } from 'react';
import { BookOpen, Code, FileText, Mail, PlayCircle, Search } from 'lucide-react';
import { LearningObject } from '../types/learning-object';

const ICON = { size: 16, strokeWidth: 1.5 };

function fallbackIcon(item: Pick<LearningObject, 'source' | 'type'>) {
  if (item.source === 'youtube') return <PlayCircle {...ICON} />;
  if (item.source === 'github') return <Code {...ICON} />;
  if (item.source === 'substack') return <Mail {...ICON} />;
  if (item.source === 'pdf') return <FileText {...ICON} />;
  if (item.source === 'google-search' || item.type === 'research') return <Search {...ICON} />;
  return <BookOpen {...ICON} />;
}

/** Thumbnail (large) or favicon (small), falling back to a line icon for the source. */
export const ItemIcon: React.FC<{
  item: Pick<LearningObject, 'source' | 'type' | 'thumbnail' | 'favicon'>;
  large?: boolean;
  className?: string;
}> = ({ item, large = false, className }) => {
  const [failed, setFailed] = useState<string | null>(null);
  const src = large && item.thumbnail ? item.thumbnail : item.favicon;
  const showImage = !!src && failed !== src;
  const isThumb = large && src === item.thumbnail;

  return (
    <span className={className} aria-hidden="true">
      {showImage ? (
        <img src={src} alt="" className={isThumb ? undefined : 'favicon'} onError={() => setFailed(src)} />
      ) : (
        fallbackIcon(item)
      )}
    </span>
  );
};
