import React from 'react';
import { Bell, CalendarPlus, Check, EyeOff, Mail, Play, RotateCcw, Trash2 } from 'lucide-react';
import { LearningObject } from '../types/learning-object';
import { ItemIcon } from './ItemIcon';
import { Menu, MenuItem } from './Menu';
import { ResumeMarker } from './ResumeMarker';
import { reminderLabel, sourceLabel, timeLeftLabel } from '../utils/format';
import { useItemActions } from '../hooks/useItemActions';

const I = { size: 16, strokeWidth: 1.5 };

type Actions = ReturnType<typeof useItemActions>;

export function itemMenu(item: LearningObject, actions: Actions, onRemind?: (item: LearningObject) => void): MenuItem[] {
  const inQueue = item.status === 'unfinished' || item.status === 'snoozed' || item.status === 'active';
  const list: MenuItem[] = [];
  if (inQueue) {
    if (onRemind) list.push({ key: 'remind', label: item.scheduledTime ? 'Change reminder' : 'Remind me', icon: <Bell {...I} />, onSelect: () => onRemind(item) });
    list.push(
      { key: 'calendar', label: 'Add to calendar', icon: <CalendarPlus {...I} />, onSelect: () => actions.addToCalendar(item) },
      { key: 'email', label: 'Email link', icon: <Mail {...I} />, onSelect: () => actions.email(item) },
      { key: 'done', label: 'Mark as done', icon: <Check {...I} />, separatorBefore: true, onSelect: () => actions.complete(item) },
      { key: 'dismiss', label: 'Dismiss', icon: <EyeOff {...I} />, onSelect: () => actions.dismiss(item) }
    );
  } else {
    list.push({ key: 'resume', label: 'Open', icon: <Play {...I} />, onSelect: () => actions.resume(item) });
    if (item.status === 'dismissed' || item.status === 'completed') {
      list.push({ key: 'requeue', label: 'Back to queue', icon: <RotateCcw {...I} />, onSelect: () => actions.requeue(item) });
    }
  }
  list.push({ key: 'delete', label: 'Delete', icon: <Trash2 {...I} />, danger: true, separatorBefore: true, onSelect: () => actions.remove(item) });
  return list;
}

const STATUS_TEXT: Partial<Record<LearningObject['status'], string>> = {
  completed: 'Done',
  dismissed: 'Dismissed'
};

interface ItemRowProps {
  item: LearningObject;
  actions: Actions;
  onRemind?: (item: LearningObject) => void;
  /** History shows the status of finished and dismissed items. */
  showStatus?: boolean;
}

/** One line of the queue: the whole row resumes, the ⋯ menu holds everything else. */
export const ItemRow: React.FC<ItemRowProps> = ({ item, actions, onRemind, showStatus = false }) => {
  const statusText = showStatus ? STATUS_TEXT[item.status] : undefined;
  const reminder = item.status === 'snoozed' && item.scheduledTime ? reminderLabel(item.scheduledTime) : null;

  return (
    <li className={`row${statusText ? ' row-muted' : ''}`}>
      <button
        type="button"
        className="row-main"
        data-row
        onClick={() => actions.resume(item)}
        onKeyDown={(e) => {
          if (e.key === 'Delete' || (e.key === 'Backspace' && (e.metaKey || e.ctrlKey))) {
            e.preventDefault();
            actions.remove(item);
          }
        }}
        aria-label={`${statusText === 'Done' ? 'Open' : 'Resume'} ${item.title}`}
        title={item.url}
      >
        <ItemIcon item={item} className="row-icon" />
        <span className="row-body">
          <span className="row-title truncate">{item.title}</span>
          <span className="row-meta">
            {statusText ? (
              <span>{statusText}</span>
            ) : (
              <ResumeMarker item={item} />
            )}
            {reminder ? (
              <span className="row-flag">
                <Bell size={12} strokeWidth={1.5} aria-hidden="true" />
                <span className="sr-only">Reminder</span> {reminder}
              </span>
            ) : item.status === 'active' ? (
              <span className="row-flag row-flag-live">Open now</span>
            ) : (
              <span className="truncate">
                {sourceLabel(item.source)}
                {!statusText && ` · ${timeLeftLabel(item.estimatedRemainingMinutes)}`}
              </span>
            )}
          </span>
        </span>
      </button>
      <div className="row-side">
        <Menu label={`Actions for ${item.title}`} items={itemMenu(item, actions, onRemind)} />
      </div>
    </li>
  );
};

/** Arrow keys move between rows of a list. */
export function onListKeyDown(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const target = e.target as HTMLElement;
  if (!target.matches('[data-row]')) return;
  const root = e.currentTarget.closest('.page') || e.currentTarget;
  const rows = Array.from(root.querySelectorAll<HTMLElement>('[data-row]'));
  const i = rows.indexOf(target);
  const next = rows[e.key === 'ArrowDown' ? i + 1 : i - 1];
  if (next) {
    e.preventDefault();
    next.focus();
  }
}
