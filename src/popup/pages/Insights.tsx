import React from 'react';
import { useStats } from '../../hooks/useStats';
import { BadgeGrid } from '../../components/BadgeGrid';
import { Award, Zap, TrendingUp, ShieldCheck, Clock } from 'lucide-react';
import { getLevelInfo } from '../../utils/levels';

export const Insights: React.FC = () => {
  const { stats } = useStats();

  const levelInfo = getLevelInfo(stats.xp, stats);
  const learningHours = (stats.totalLearningMinutes / 60).toFixed(1);
  const consistencyPercent = stats.sessionsStarted > 0
    ? Math.round((stats.sessionsFinished / stats.sessionsStarted) * 100)
    : 100;
  const topTopic = stats.topTopics[0]?.topic || 'Engineering & Tech';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '12px', overflowY: 'auto', paddingRight: '2px' }}>
      {/* Page Title */}
      <div style={{ padding: '0 4px' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--nm-text-primary)' }}>
          Learning Mastery & Insights
        </h2>
        <p style={{ fontSize: '11px', color: 'var(--nm-text-secondary)', fontStyle: 'italic', marginTop: '2px' }}>
          Standardized learning levels, continuity ratings, achievements, and perks
        </p>
      </div>

      {/* Level & Continuity Rating Card */}
      <div
        className="nm-card animate-fade-in"
        style={{
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          background: 'var(--nm-bg)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '15px', fontWeight: 800, color: 'var(--nm-text-primary)' }}>
                Level {levelInfo.level}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--nm-text-secondary)', fontWeight: 600 }}>
                · {levelInfo.rankTitle}
              </span>
            </div>
            <p style={{ fontSize: '10px', color: 'var(--nm-text-secondary)', marginTop: '2px' }}>
              Next tier at {levelInfo.nextTierRating} rating
            </p>
          </div>

          <div
            style={{
              padding: '4px 10px',
              borderRadius: '20px',
              background: 'var(--nm-bg)',
              boxShadow: 'inset 2px 2px 4px var(--nm-shadow-dark), inset -2px -2px 4px var(--nm-shadow-light)',
              border: `1.5px solid ${levelInfo.tierColor}`,
              display: 'flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <ShieldCheck size={13} color={levelInfo.tierColor} />
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--nm-text-primary)' }}>
              {levelInfo.tierName} {levelInfo.rating}
            </span>
          </div>
        </div>

        {/* Level XP Progress Bar */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontWeight: 600, color: 'var(--nm-text-secondary)', marginBottom: '4px' }}>
            <span>Level {levelInfo.level} Progress</span>
            <span>{levelInfo.currentLevelXp} / {levelInfo.xpForNextLevel} XP ({levelInfo.progressPercent}%)</span>
          </div>
          <div
            style={{
              width: '100%',
              height: '8px',
              backgroundColor: 'var(--nm-bg)',
              borderRadius: '4px',
              overflow: 'hidden',
              boxShadow: 'inset 2px 2px 4px var(--nm-shadow-dark), inset -2px -2px 4px var(--nm-shadow-light)'
            }}
          >
            <div
              style={{
                width: `${levelInfo.progressPercent}%`,
                height: '100%',
                background: 'var(--nm-accent)',
                borderRadius: '4px',
                transition: 'width 0.4s ease'
              }}
            />
          </div>
        </div>
      </div>

      {/* Grid of Key Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
        <div className="nm-card nm-card-interactive animate-fade-in" style={statCardStyle}>
          <span style={{ fontSize: '11px', color: 'var(--nm-text-secondary)', fontWeight: 600 }}>Started Sessions</span>
          <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--nm-text-primary)', marginTop: '2px' }}>{stats.sessionsStarted}</span>
        </div>
        <div className="nm-card nm-card-interactive animate-fade-in" style={{ ...statCardStyle, animationDelay: '0.05s' }}>
          <span style={{ fontSize: '11px', color: 'var(--nm-text-secondary)', fontWeight: 600 }}>Finished</span>
          <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--nm-accent)', marginTop: '2px' }}>{stats.sessionsFinished}</span>
        </div>
        <div className="nm-card nm-card-interactive animate-fade-in" style={{ ...statCardStyle, animationDelay: '0.1s' }}>
          <span style={{ fontSize: '11px', color: 'var(--nm-text-secondary)', fontWeight: 600 }}>Recovered</span>
          <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--nm-accent)', marginTop: '2px' }}>{stats.sessionsRecovered}</span>
        </div>
        <div className="nm-card nm-card-interactive animate-fade-in" style={{ ...statCardStyle, animationDelay: '0.15s' }}>
          <span style={{ fontSize: '11px', color: 'var(--nm-text-secondary)', fontWeight: 600 }}>Learning Hours</span>
          <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--nm-success)', marginTop: '2px' }}>{learningHours}h</span>
        </div>
      </div>

      {/* Analytics Summary */}
      <div
        className="nm-card nm-card-interactive animate-fade-in"
        style={{
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          animationDelay: '0.2s'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
          <span style={{ color: 'var(--nm-text-secondary)', fontWeight: 600 }}>Continuity Consistency</span>
          <span style={{ fontWeight: 800, fontSize: '13px', color: 'var(--nm-accent)' }}>{consistencyPercent}%</span>
        </div>
        
        {/* Progress Bar */}
        <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--nm-bg)', borderRadius: '4px', overflow: 'hidden', boxShadow: 'inset 2px 2px 4px var(--nm-shadow-dark), inset -2px -2px 4px var(--nm-shadow-light)' }}>
          <div style={{ width: `${consistencyPercent}%`, height: '100%', background: 'var(--nm-accent)', borderRadius: '4px' }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', paddingTop: '4px' }}>
          <span style={{ color: 'var(--nm-text-secondary)', fontWeight: 500 }}>Longest Streak</span>
          <span style={{ fontWeight: 800, color: 'var(--nm-text-primary)' }}>{stats.longestStreak} days</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
          <span style={{ color: 'var(--nm-text-secondary)', fontWeight: 500 }}>Top Subject</span>
          <span style={{ fontWeight: 700, color: 'var(--nm-text-primary)' }}>{topTopic}</span>
        </div>
      </div>

      {/* Badges & Perks Showcase */}
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '8px', animationDelay: '0.25s' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 4px' }}>
          <Award size={16} color="var(--nm-accent)" />
          <h3 style={{ fontSize: '14px', fontWeight: 800, color: 'var(--nm-text-primary)' }}>
            Achievements & Perks
          </h3>
        </div>
        <BadgeGrid
          unlockedBadgeIds={stats.unlockedBadges}
          userLevel={levelInfo.level}
          userRating={levelInfo.rating}
        />
      </div>
    </div>
  );
};

const statCardStyle: React.CSSProperties = {
  padding: '12px 14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '2px'
};
