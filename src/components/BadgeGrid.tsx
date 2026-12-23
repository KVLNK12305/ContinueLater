import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  BookmarkPlus,
  Code,
  Compass,
  Crosshair,
  Crown,
  FileText,
  Flame,
  GraduationCap,
  Headphones,
  Layers,
  Moon,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Zap
} from 'lucide-react';
import { ALL_BADGES } from '../utils/badges';
import { ALL_PERKS, isPerkUnlocked } from '../utils/perks';

const ICONS: Record<string, typeof Award> = {
  Zap, BookOpen, GraduationCap, Headphones, Code, Flame, RotateCcw, Compass, Layers, Trophy,
  BookmarkPlus, Moon, Crosshair, Shield, FileText, Crown
};

const RARITY: Record<string, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary'
};

interface BadgeGridProps {
  unlockedBadgeIds: string[];
  userLevel?: number;
  userRating?: number;
}

export const BadgeGrid: React.FC<BadgeGridProps> = ({ unlockedBadgeIds, userLevel = 1, userRating = 1000 }) => {
  const [view, setView] = useState<'badges' | 'perks'>('badges');
  const unlockedPerks = ALL_PERKS.filter((p) => isPerkUnlocked(p, userLevel, userRating)).length;

  return (
    <section aria-label="Achievements and perks">
      <div className="section-head">
        <h2 className="section-title">Achievements</h2>
        <div className="seg" role="group" aria-label="Show">
          <button type="button" aria-pressed={view === 'badges'} onClick={() => setView('badges')}>
            Badges <span className="mono muted">{unlockedBadgeIds.length}/{ALL_BADGES.length}</span>
          </button>
          <button type="button" aria-pressed={view === 'perks'} onClick={() => setView('perks')}>
            Perks <span className="mono muted">{unlockedPerks}/{ALL_PERKS.length}</span>
          </button>
        </div>
      </div>

      {view === 'badges' ? (
        <ul className="badges">
          {ALL_BADGES.map((badge) => {
            const unlocked = unlockedBadgeIds.includes(badge.id);
            const Icon = ICONS[badge.icon] || Award;
            return (
              <li key={badge.id} className={`badge${unlocked ? '' : ' badge-locked'}`}>
                <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                <span className="badge-name">{badge.name}</span>
                <span className="badge-text">{badge.description}</span>
                <span className="badge-rarity">
                  {unlocked ? RARITY[badge.rarity || 'common'] : `Locked · ${RARITY[badge.rarity || 'common']}`}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="panel">
          {ALL_PERKS.map((perk) => {
            const on = isPerkUnlocked(perk, userLevel, userRating);
            const Icon = ICONS[perk.icon] || Sparkles;
            return (
              <li key={perk.id} className={`perk${on ? ' perk-on' : ''}`}>
                <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                <div className="perk-body">
                  <div className="perk-name">{perk.name}</div>
                  <p className="perk-text">{perk.description}</p>
                </div>
                <span className="perk-state">{on ? 'Active' : `Level ${perk.minLevel}`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
