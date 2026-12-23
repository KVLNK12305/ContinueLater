import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Check, Flame, Play, Search } from 'lucide-react';
import { useLearningItems } from '../../hooks/useLearningItems';
import { useItemActions } from '../../hooks/useItemActions';
import { useStats } from '../../hooks/useStats';
import { useSettings } from '../../hooks/useSettings';
import { filterAndSearchLearningItems } from '../../utils/search';
import { getLevelInfo } from '../../utils/levels';
import { durationLabel, plural, reminderLabel, sourceLabel, timeLeftLabel } from '../../utils/format';
import { FilterCategory, DEFAULT_FILTERS } from '../../types/filters';
import { LearningObject } from '../../types/learning-object';
import { FilterBar } from '../../components/FilterBar';
import { SearchBar } from '../../components/SearchBar';
import { EmptyState } from '../../components/EmptyState';
import { ItemIcon } from '../../components/ItemIcon';
import { ItemRow, itemMenu, onListKeyDown } from '../../components/ItemRow';
import { Menu } from '../../components/Menu';
import { ResumeMarker } from '../../components/ResumeMarker';
import { ScheduleModal } from '../../components/ScheduleModal';
import { useToast } from '../../components/Toast';

const IN_QUEUE = new Set(['unfinished', 'snoozed', 'active']);

function subtitleOf(item: LearningObject) {
  const by = item.metadata?.channel || item.metadata?.author || item.metadata?.repo || item.subtitle;
  return [sourceLabel(item.source), by && by !== sourceLabel(item.source) ? by : ''].filter(Boolean).join(' · ');
}

export const Dashboard: React.FC = () => {
  const api = useLearningItems();
  const { items, loading, refreshItems, captureCurrentTab } = api;
  const actions = useItemActions(api);
  const { stats } = useStats();
  const { settings } = useSettings();
  const toast = useToast();
  const searchRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<FilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [capture, setCapture] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [reminderFor, setReminderFor] = useState<LearningObject | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 150);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // "/" jumps to search, like most reading tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === '/' && !/input|select|textarea/i.test(el.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const queue = useMemo(() => items.filter((i) => IN_QUEUE.has(i.status)), [items]);

  const filtered = useMemo(
    () => filterAndSearchLearningItems(queue, { ...DEFAULT_FILTERS, category, searchQuery: debouncedQuery }),
    [queue, category, debouncedQuery]
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: queue.length };
    const bump = (k: string) => { c[k] = (c[k] || 0) + 1; };
    for (const item of queue) {
      bump(item.type);
      if (item.source === 'youtube' && item.type !== 'watching') bump('watching');
      if (item.source === 'github' && item.type !== 'github') bump('github');
      if (item.source === 'substack' && item.type !== 'newsletters') bump('newsletters');
      if (['medium', 'devto', 'hashnode'].includes(item.source) && item.type !== 'articles') bump('articles');
      if (item.source === 'pdf' && item.type !== 'pdf') bump('pdf');
    }
    return c;
  }, [queue]);

  const level = getLevelInfo(stats.xp, stats);
  const totalLeft = queue.reduce((acc, i) => acc + (i.estimatedRemainingMinutes || 0), 0);
  const searching = debouncedQuery.trim().length > 0;
  const [next, ...rest] = filtered;

  const handleCapture = async () => {
    setCapture('saving');
    const ok = await captureCurrentTab();
    if (ok) {
      setCapture('saved');
      setTimeout(() => setCapture('idle'), 1600);
    } else {
      setCapture('idle');
      toast({ message: "This tab can't be saved" });
    }
  };

  return (
    <div className="page enter">
      <header className="page-head">
        <h1 className="wordmark">ContinueLater</h1>
        <div
          className="head-meta"
          title={`${level.currentLevelXp} / ${level.xpForNextLevel} XP to level ${level.level + 1} · ${level.tierName} ${level.rating}`}
        >
          <span>
            <Flame size={14} strokeWidth={1.5} aria-hidden="true" />
            <span className="num">{plural(stats.currentStreak, 'day')}</span>
          </span>
          <span className="num">Level {level.level}</span>
        </div>
      </header>

      <div className="toolbar">
        <SearchBar ref={searchRef} value={searchQuery} onChange={setSearchQuery} />
        <button
          type="button"
          className="btn"
          onClick={handleCapture}
          disabled={capture === 'saving'}
          title="Save the current tab to the queue"
        >
          {capture === 'saved' ? <Check size={16} strokeWidth={1.5} /> : <BookmarkPlus size={16} strokeWidth={1.5} />}
          {capture === 'saved' ? 'Saved' : capture === 'saving' ? 'Saving' : 'Save tab'}
        </button>
      </div>

      <FilterBar activeCategory={category} onSelectCategory={setCategory} counts={counts} />

      <div className="page-scroll" onKeyDown={onListKeyDown}>
        {loading ? (
          <p className="status-line">Loading</p>
        ) : !next ? (
          searching || category !== 'all' ? (
            <EmptyState
              icon={<Search size={20} strokeWidth={1.5} />}
              title="Nothing matches"
              description={searching ? `No unfinished item matches “${debouncedQuery.trim()}”.` : 'Nothing of this kind is waiting.'}
            />
          ) : (
            <EmptyState
              title="Your queue is empty"
              description="Start a video or an article on a supported site and leave before the end. It will wait here, with the exact spot you stopped at."
            >
              <p className="empty-sources">
                <span>YouTube</span><span>Medium</span><span>Substack</span><span>DEV</span><span>GitHub</span><span>Wikipedia</span><span>PDFs</span>
              </p>
            </EmptyState>
          )
        ) : (
          <div className="stack">
            <section className="next" aria-label="Next up">
              <div className="section-label">
                <span className="next-label">{searching ? 'Best match' : 'Next up'}</span>
                {next.status === 'snoozed' && next.scheduledTime ? (
                  <span className="next-label">Reminder {reminderLabel(next.scheduledTime)}</span>
                ) : next.status === 'active' ? (
                  <span className="next-label">Open now</span>
                ) : null}
              </div>
              <div className="next-body">
                <ItemIcon item={next} large className="next-thumb" />
                <div className="next-text">
                  <h2 className="next-title" title={next.title}>{next.title}</h2>
                  <p className="next-sub truncate">{subtitleOf(next)}</p>
                </div>
              </div>
              <div className="next-foot">
                <ResumeMarker item={next} />
                <span className="marker-label muted">{timeLeftLabel(next.estimatedRemainingMinutes)}</span>
              </div>
              <div className="next-foot">
                <button type="button" className="btn btn-primary" data-row onClick={() => actions.resume(next)}>
                  <Play size={14} strokeWidth={1.5} /> Resume
                </button>
                <span className="spacer" />
                <Menu label={`Actions for ${next.title}`} items={itemMenu(next, actions, setReminderFor)} />
              </div>
            </section>

            {rest.length > 0 && (
              <section aria-label="Queue">
                <h2 className="section-label">
                  <span>{searching ? 'Other matches' : 'Later'}</span>
                  <span className="mono">
                    {plural(filtered.length, 'item')}
                    {!searching && category === 'all' && ` · ${durationLabel(totalLeft)}`}
                  </span>
                </h2>
                <ul className="list">
                  {rest.map((item) => (
                    <ItemRow key={item.id} item={item} actions={actions} onRemind={setReminderFor} />
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>

      {reminderFor && (
        <ScheduleModal
          itemId={reminderFor.id}
          itemTitle={reminderFor.title}
          hasReminder={reminderFor.status === 'snoozed' && !!reminderFor.scheduledTime}
          initialOption={settings.defaultReminderSchedule === 'never' ? 'tomorrow' : settings.defaultReminderSchedule}
          onClose={() => setReminderFor(null)}
          onScheduled={(at) => {
            refreshItems();
            toast({ message: at ? `Reminder set for ${reminderLabel(at)}` : 'Reminder removed' });
          }}
        />
      )}
    </div>
  );
};
