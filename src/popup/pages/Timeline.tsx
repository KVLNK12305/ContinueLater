import React, { useMemo, useState } from 'react';
import { useLearningItems } from '../../hooks/useLearningItems';
import { useItemActions } from '../../hooks/useItemActions';
import { formatRelativeDate } from '../../utils/time';
import { plural, reminderLabel } from '../../utils/format';
import { LearningObject } from '../../types/learning-object';
import { EmptyState } from '../../components/EmptyState';
import { ItemRow, onListKeyDown } from '../../components/ItemRow';
import { ScheduleModal } from '../../components/ScheduleModal';
import { useToast } from '../../components/Toast';

export const Timeline: React.FC = () => {
  const api = useLearningItems();
  const { items, loading, refreshItems } = api;
  const actions = useItemActions(api);
  const toast = useToast();
  const [reminderFor, setReminderFor] = useState<LearningObject | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, LearningObject[]>();
    const sorted = [...items].sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
    for (const item of sorted) {
      const key = formatRelativeDate(item.lastSeen);
      map.set(key, [...(map.get(key) || []), item]);
    }
    return [...map.entries()];
  }, [items]);

  const done = items.filter((i) => i.status === 'completed').length;

  return (
    <div className="page enter">
      <header className="page-head">
        <div>
          <h1 className="page-title">History</h1>
          <p className="page-sub">
            Everything you opened, newest first{items.length > 0 && ` · ${plural(items.length, 'item')}, ${done} done`}
          </p>
        </div>
      </header>

      <div className="page-scroll" onKeyDown={onListKeyDown}>
        {loading ? (
          <p className="status-line">Loading</p>
        ) : groups.length === 0 ? (
          <EmptyState
            title="No history yet"
            description="Videos, articles and repos you spend time on show up here by day, including the ones you finished."
          />
        ) : (
          <div className="stack">
            {groups.map(([title, groupItems]) => (
              <section key={title} aria-label={title}>
                <h2 className="section-label">
                  <span>{title}</span>
                  <span className="mono">{groupItems.length}</span>
                </h2>
                <ul className="list">
                  {groupItems.map((item) => (
                    <ItemRow key={item.id} item={item} actions={actions} onRemind={setReminderFor} showStatus />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {reminderFor && (
        <ScheduleModal
          itemId={reminderFor.id}
          itemTitle={reminderFor.title}
          hasReminder={reminderFor.status === 'snoozed' && !!reminderFor.scheduledTime}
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
