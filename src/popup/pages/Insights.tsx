import React from 'react';
import { useStats } from '../../hooks/useStats';
import { BadgeGrid } from '../../components/BadgeGrid';
import { getLevelInfo } from '../../utils/levels';
import { durationLabel, plural } from '../../utils/format';

export const Insights: React.FC = () => {
  const { stats } = useStats();
  const level = getLevelInfo(stats.xp, stats);

  const minutes = stats.totalLearningSeconds !== undefined
    ? Math.round(stats.totalLearningSeconds / 60)
    : stats.totalLearningMinutes;
  const finishRate = stats.sessionsStarted > 0
    ? `${Math.round((stats.sessionsFinished / stats.sessionsStarted) * 100)}%`
    : '–';
  const topTopic = stats.topTopics[0]?.topic;
  const xpToGo = Math.max(0, level.xpForNextLevel - level.currentLevelXp);
  const hours = minutes >= 60 ? (minutes / 60).toFixed(1) : String(minutes);

  return (
    <div className="page enter">
      <header className="page-head">
        <div>
          <h1 className="page-title">Insights</h1>
          <p className="page-sub">Measured from time you actually spent on the page</p>
        </div>
      </header>

      <div className="page-scroll">
        <div className="stack">
          <section className="panel" aria-label="Level">
            <div className="level">
              <div className="level-top">
                <div>
                  <div className="level-figure">Level {level.level}</div>
                  <div className="level-rank">{level.rankTitle}</div>
                </div>
                <div className="level-tier">
                  <strong>{level.rating}</strong>
                  {level.tierName} rating
                </div>
              </div>
              <div>
                <div
                  className="bar"
                  role="progressbar"
                  aria-label={`Progress to level ${level.level + 1}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={level.progressPercent}
                  style={{ '--f': level.progressPercent / 100 } as React.CSSProperties}
                >
                  <span className="bar-fill" />
                </div>
                <div className="bar-caption">
                  <span className="mono">{level.currentLevelXp} / {level.xpForNextLevel} XP</span>
                  <span>{xpToGo} XP to level {level.level + 1}</span>
                </div>
              </div>
            </div>
            <div className="stats">
              <div className="stat">
                <div className="stat-value">{stats.sessionsStarted}</div>
                <div className="stat-label">Started</div>
              </div>
              <div className="stat">
                <div className="stat-value">{stats.sessionsFinished}</div>
                <div className="stat-label">Finished</div>
              </div>
              <div className="stat">
                <div className="stat-value">{stats.sessionsRecovered}</div>
                <div className="stat-label">Picked up</div>
              </div>
              <div className="stat">
                <div className="stat-value">{hours}</div>
                <div className="stat-label">{minutes >= 60 ? 'Hours' : 'Minutes'}</div>
              </div>
            </div>
          </section>

          <section className="panel" aria-label="Details">
            <dl className="dl">
              <div className="dl-row">
                <dt>Finish rate</dt>
                <dd>{finishRate}</dd>
              </div>
              <div className="dl-row">
                <dt>Current streak</dt>
                <dd>{plural(stats.currentStreak, 'day')}</dd>
              </div>
              <div className="dl-row">
                <dt>Longest streak</dt>
                <dd>{plural(stats.longestStreak, 'day')}</dd>
              </div>
              <div className="dl-row">
                <dt>Active time</dt>
                <dd>{durationLabel(minutes)}</dd>
              </div>
              <div className="dl-row">
                <dt>Most read</dt>
                <dd className={topTopic ? undefined : 'muted'}>{topTopic || 'Not enough yet'}</dd>
              </div>
              <div className="dl-row">
                <dt>Next tier</dt>
                <dd>at {level.nextTierRating}</dd>
              </div>
            </dl>
          </section>

          <BadgeGrid unlockedBadgeIds={stats.unlockedBadges} userLevel={level.level} userRating={level.rating} />
        </div>
      </div>
    </div>
  );
};
