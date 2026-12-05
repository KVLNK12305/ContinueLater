import React from 'react';
import { Flame, ShieldCheck } from 'lucide-react';
import { getLevelInfo } from '../utils/levels';

interface StreakDisplayProps {
  streak: number;
  xp: number;
  level: number;
  rating?: number;
}

export const StreakDisplay: React.FC<StreakDisplayProps> = ({ streak, xp, level, rating }) => {
  const levelInfo = getLevelInfo(xp, { currentStreak: streak, level, rating });

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '5px 12px',
        borderRadius: '24px',
        background: 'var(--nm-bg)',
        boxShadow: '4px 4px 8px var(--nm-shadow-dark), -4px -4px 8px var(--nm-shadow-light)',
        border: '1px solid rgba(255, 255, 255, 0.06)'
      }}
      title={`Level ${levelInfo.level} (${levelInfo.currentLevelXp}/${levelInfo.xpForNextLevel} XP to Lvl ${levelInfo.level + 1}) · Rating: ${levelInfo.rating} (${levelInfo.tierName})`}
    >
      {/* Streak */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
        <div className="nm-flame-animated" style={{ display: 'flex', alignItems: 'center' }}>
          <Flame size={15} color="var(--nm-warning)" fill="var(--nm-warning)" />
        </div>
        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--nm-text-primary)' }}>
          {streak} {streak === 1 ? 'day' : 'days'}
        </span>
      </div>

      <div style={{ width: '1px', height: '14px', background: 'var(--nm-shadow-dark)', opacity: 0.6 }} />

      {/* Level & Rating */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--nm-text-primary)' }}>
          Lvl {levelInfo.level}
        </span>
        <span
          style={{
            fontSize: '9px',
            fontWeight: 800,
            textTransform: 'uppercase',
            padding: '1px 6px',
            borderRadius: '10px',
            background: 'var(--nm-accent-soft)',
            color: 'var(--nm-on-accent-soft, #ffffff)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px'
          }}
        >
          <ShieldCheck size={9} />
          {levelInfo.tierName} {levelInfo.rating}
        </span>
      </div>
    </div>
  );
};
