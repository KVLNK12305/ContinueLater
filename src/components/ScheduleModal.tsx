import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ScheduleOption } from '../types/enums';
import { sendCommand } from '../utils/commands-client';
import { calculateScheduleTimestamp } from '../utils/time';
import { reminderLabel } from '../utils/format';

interface ScheduleModalProps {
  itemId: string;
  itemTitle: string;
  hasReminder?: boolean;
  initialOption?: ScheduleOption;
  onClose: () => void;
  onScheduled: (scheduledTime?: number) => void;
}

const OPTIONS: { key: Exclude<ScheduleOption, 'never'>; label: string }[] = [
  { key: 'after_lunch', label: 'After lunch' },
  { key: 'this_evening', label: 'This evening' },
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: 'weekend', label: 'This weekend' },
  { key: 'next_monday', label: 'Next Monday' },
  { key: 'custom', label: 'Pick a time' }
];

/** datetime-local wants local time without seconds, e.g. 2026-12-23T16:05 */
function toLocalInput(ts: number) {
  const d = new Date(ts);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  itemId,
  itemTitle,
  hasReminder = false,
  initialOption = 'tomorrow',
  onClose,
  onScheduled
}) => {
  const [now] = useState(() => Date.now());
  const presetTimes = useMemo(() => {
    const out: Partial<Record<ScheduleOption, number>> = {};
    for (const o of OPTIONS) if (o.key !== 'custom') out[o.key] = calculateScheduleTimestamp(o.key);
    return out;
  }, []);
  // Presets that have already passed today (after lunch at 4 PM) are hidden.
  const options = OPTIONS.filter((o) => o.key === 'custom' || (presetTimes[o.key] || 0) > now + 60_000);

  const [selected, setSelected] = useState<ScheduleOption>(() =>
    options.some((o) => o.key === initialOption) ? initialOption : 'tomorrow'
  );
  const [customDateTime, setCustomDateTime] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus();
    return () => previous?.focus?.();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !dialogRef.current) return;
    // Keep focus inside the dialog.
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:checked, input:not([type="radio"])')
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const save = async (option: ScheduleOption) => {
    setError('');
    setSaving(true);
    const customTime = option === 'custom' && customDateTime ? new Date(customDateTime).getTime() : undefined;
    const res = await sendCommand({ type: 'SCHEDULE_REMINDER', id: itemId, option, customTime });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onScheduled(res.scheduledTime);
    onClose();
  };

  const needsCustomDate = selected === 'custom' && !customDateTime;

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
      >
        <div className="dialog-head">
          <div className="truncate">
            <h2 id={titleId} className="dialog-title">Remind me</h2>
            <p className="dialog-sub truncate" title={itemTitle}>{itemTitle}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="dialog-body" role="radiogroup" aria-label="When">
          {options.map((opt) => (
            <React.Fragment key={opt.key}>
              <label className="option">
                <input
                  type="radio"
                  name="schedule"
                  checked={selected === opt.key}
                  onChange={() => setSelected(opt.key)}
                />
                <span className="option-label">{opt.label}</span>
                {opt.key !== 'custom' && presetTimes[opt.key] && (
                  <span className="option-when">{reminderLabel(presetTimes[opt.key]!)}</span>
                )}
              </label>
              {opt.key === 'custom' && selected === 'custom' && (
                <div className="option-custom">
                  <input
                    type="datetime-local"
                    className="input"
                    aria-label="Date and time"
                    value={customDateTime}
                    min={toLocalInput(now + 60_000)}
                    onChange={(e) => setCustomDateTime(e.target.value)}
                  />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="dialog-foot">
          {hasReminder && (
            <button type="button" className="btn btn-quiet btn-danger" disabled={saving} onClick={() => save('never')}>
              Remove reminder
            </button>
          )}
          {error ? <span role="alert" className="form-error spacer">{error}</span> : <span className="spacer" />}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || needsCustomDate}
            onClick={() => save(selected)}
          >
            Set reminder
          </button>
        </div>
      </div>
    </div>
  );
};
