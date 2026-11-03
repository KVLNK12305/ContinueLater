import React from 'react';
import { LearningObject } from '../types/learning-object';
import { generateGoogleCalendarUrl } from '../utils/calendar';
import { Calendar } from 'lucide-react';

interface CalendarButtonProps {
  item: LearningObject;
  showText?: boolean;
}

export const CalendarButton: React.FC<CalendarButtonProps> = ({ item, showText = false }) => {
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const url = generateGoogleCalendarUrl(item);
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank');
    }
  };

  return (
    <button
      onClick={handleClick}
      title="Add to Google Calendar"
      aria-label="Add to Google Calendar"
      className={showText ? 'nm-btn nm-btn-secondary' : 'nm-btn-icon nm-btn-icon-sm'}
      style={showText ? { fontSize: '11px', padding: '4px 10px' } : undefined}
    >
      <Calendar size={13} />
      {showText && <span>Calendar</span>}
    </button>
  );
};
