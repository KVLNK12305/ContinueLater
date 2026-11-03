import React from 'react';
import { LearningObject } from '../types/learning-object';
import { generateMailtoUrl } from '../utils/email';
import { Mail } from 'lucide-react';

interface EmailButtonProps {
  item: LearningObject;
  showText?: boolean;
}

export const EmailButton: React.FC<EmailButtonProps> = ({ item, showText = false }) => {
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const url = generateMailtoUrl(item);
    window.open(url, '_self');
  };

  return (
    <button
      onClick={handleClick}
      title="Email yourself this link"
      aria-label="Email yourself this link"
      className={showText ? 'nm-btn nm-btn-secondary' : 'nm-btn-icon nm-btn-icon-sm'}
      style={showText ? { fontSize: '11px', padding: '4px 10px' } : undefined}
    >
      <Mail size={13} />
      {showText && <span>Email</span>}
    </button>
  );
};
