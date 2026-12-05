import React, { useState } from 'react';
import { ALL_BADGES } from '../utils/badges';
import { ALL_PERKS, isPerkUnlocked } from '../utils/perks';
import {
  BookOpen,
  GraduationCap,
  Headphones,
  Code,
  Flame,
  Zap,
  RotateCcw,
  Compass,
  Layers,
  Trophy,
  Crown,
  Moon,
  Shield,
  Crosshair,
  BookmarkPlus,
  FileText,
  Lock,
  CheckCircle2,
  Award,
  Sparkles
} from 'lucide-react';

interface BadgeGridProps {
  unlockedBadgeIds: string[];
  userLevel?: number;
  userRating?: number;
}

export const BadgeGrid: React.FC<BadgeGridProps> = ({
  unlockedBadgeIds,
  userLevel = 1,
  userRating = 1000
}) => {
  const [activeView, setActiveView] = useState<'badges' | 'perks'>('badges');

  const renderBadgeIcon = (iconName: string, isUnlocked: boolean) => {
    const props = {
      size: 22,
      color: isUnlocked ? 'var(--nm-accent)' : 'var(--nm-text-secondary)'
    };

    switch (iconName) {
      case 'Zap': return <Zap {...props} />;
      case 'BookOpen': return <BookOpen {...props} />;
      case 'GraduationCap': return <GraduationCap {...props} />;
      case 'Headphones': return <Headphones {...props} />;
      case 'Code': return <Code {...props} />;
      case 'Flame': return <Flame {...props} />;
      case 'RotateCcw': return <RotateCcw {...props} />;
      case 'Compass': return <Compass {...props} />;
      case 'Layers': return <Layers {...props} />;
      case 'Trophy': return <Trophy {...props} />;
      default: return <Award {...props} />;
    }
  };

  const renderPerkIcon = (iconName: string, isUnlocked: boolean) => {
    const props = {
      size: 20,
      color: isUnlocked ? 'var(--nm-accent)' : 'var(--nm-text-secondary)'
    };

    switch (iconName) {
      case 'BookmarkPlus': return <BookmarkPlus {...props} />;
      case 'Moon': return <Moon {...props} />;
      case 'Zap': return <Zap {...props} />;
      case 'Crosshair': return <Crosshair {...props} />;
      case 'Shield': return <Shield {...props} />;
      case 'Layers': return <Layers {...props} />;
      case 'FileText': return <FileText {...props} />;
      case 'Crown': return <Crown {...props} />;
      default: return <Sparkles {...props} />;
    }
  };

  const getRarityBadgeStyle = (rarity: string = 'common') => {
    switch (rarity) {
      case 'legendary':
        return { color: '#FBC531', bg: 'rgba(251, 197, 49, 0.15)', border: 'rgba(251, 197, 49, 0.4)' };
      case 'epic':
        return { color: '#9C88FF', bg: 'rgba(156, 136, 255, 0.15)', border: 'rgba(156, 136, 255, 0.4)' };
      case 'rare':
        return { color: '#00A8FF', bg: 'rgba(0, 168, 255, 0.15)', border: 'rgba(0, 168, 255, 0.4)' };
      default:
        return { color: 'var(--nm-text-secondary)', bg: 'rgba(255, 255, 255, 0.05)', border: 'rgba(255, 255, 255, 0.1)' };
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Sub-tab view toggle */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={() => setActiveView('badges')}
          className={`nm-chip ${activeView === 'badges' ? 'nm-chip-active' : ''}`}
          style={{ flex: 1, justifyContent: 'center', padding: '6px 12px', fontSize: '11px' }}
        >
          <Award size={13} /> Achievements ({unlockedBadgeIds.length}/{ALL_BADGES.length})
        </button>
        <button
          onClick={() => setActiveView('perks')}
          className={`nm-chip ${activeView === 'perks' ? 'nm-chip-active' : ''}`}
          style={{ flex: 1, justifyContent: 'center', padding: '6px 12px', fontSize: '11px' }}
        >
          <Sparkles size={13} /> Unlocked Perks
        </button>
      </div>

      {activeView === 'badges' ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '10px'
          }}
        >
          {ALL_BADGES.map((badge) => {
            const isUnlocked = unlockedBadgeIds.includes(badge.id);
            const rarityStyle = getRarityBadgeStyle(badge.rarity);

            return (
              <div
                key={badge.id}
                className={`nm-card ${isUnlocked ? 'nm-pop-in' : ''}`}
                style={{
                  padding: '12px 6px',
                  backgroundColor: 'var(--nm-bg)',
                  boxShadow: isUnlocked
                    ? '4px 4px 8px var(--nm-shadow-dark), -4px -4px 8px var(--nm-shadow-light)'
                    : 'inset 2px 2px 4px var(--nm-shadow-dark), inset -2px -2px 4px var(--nm-shadow-light)',
                  border: isUnlocked ? '1.5px solid var(--nm-accent)' : '1px solid rgba(255,255,255,0.04)',
                  opacity: isUnlocked ? 1 : 0.5,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '6px',
                  position: 'relative'
                }}
              >
                {/* Rarity Tag */}
                {badge.rarity && (
                  <span
                    style={{
                      fontSize: '7px',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                      color: rarityStyle.color,
                      backgroundColor: rarityStyle.bg,
                      border: `1px solid ${rarityStyle.border}`,
                      padding: '1px 4px',
                      borderRadius: '4px'
                    }}
                  >
                    {badge.rarity}
                  </span>
                )}

                {renderBadgeIcon(badge.icon, isUnlocked)}

                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: isUnlocked ? 'var(--nm-text-primary)' : 'var(--nm-text-secondary)',
                    lineHeight: 1.2
                  }}
                >
                  {badge.name}
                </span>

                <span
                  style={{
                    fontSize: '9px',
                    color: 'var(--nm-text-secondary)',
                    lineHeight: 1.2
                  }}
                >
                  {badge.description}
                </span>

                {badge.perkUnlocked && isUnlocked && (
                  <span
                    style={{
                      fontSize: '8px',
                      fontWeight: 700,
                      color: 'var(--nm-accent)',
                      marginTop: '2px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '2px'
                    }}
                  >
                    <CheckCircle2 size={8} /> {badge.perkUnlocked}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {ALL_PERKS.map((perk) => {
            const isUnlocked = isPerkUnlocked(perk, userLevel, userRating);

            return (
              <div
                key={perk.id}
                className="nm-card"
                style={{
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  opacity: isUnlocked ? 1 : 0.6,
                  border: isUnlocked ? '1px solid rgba(255,255,255,0.08)' : '1px dashed rgba(255,255,255,0.05)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '10px',
                      background: 'var(--nm-bg)',
                      boxShadow: isUnlocked
                        ? '3px 3px 6px var(--nm-shadow-dark), -3px -3px 6px var(--nm-shadow-light)'
                        : 'inset 2px 2px 4px var(--nm-shadow-dark), inset -2px -2px 4px var(--nm-shadow-light)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {renderPerkIcon(perk.icon, isUnlocked)}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <h4 style={{ fontSize: '12px', fontWeight: 700, color: 'var(--nm-text-primary)' }}>
                        {perk.name}
                      </h4>
                      <span
                        style={{
                          fontSize: '8px',
                          fontWeight: 800,
                          padding: '1px 5px',
                          borderRadius: '4px',
                          background: isUnlocked ? 'var(--nm-accent-soft)' : 'var(--nm-shadow-dark)',
                          color: isUnlocked ? 'var(--nm-on-accent-soft, #ffffff)' : 'var(--nm-text-primary)',
                          textTransform: 'uppercase'
                        }}
                      >
                        {perk.tierRequired}
                      </span>
                    </div>
                    <p style={{ fontSize: '10px', color: 'var(--nm-text-secondary)', marginTop: '2px', lineHeight: 1.3 }}>
                      {perk.description}
                    </p>
                  </div>
                </div>

                <div style={{ flexShrink: 0 }}>
                  {isUnlocked ? (
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        color: 'var(--nm-success)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                        padding: '3px 8px',
                        borderRadius: '12px',
                        background: 'rgba(46, 125, 90, 0.1)'
                      }}
                    >
                      <CheckCircle2 size={10} /> Active
                    </span>
                  ) : (
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 600,
                        color: 'var(--nm-text-secondary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px'
                      }}
                    >
                      <Lock size={10} /> Lvl {perk.minLevel}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
