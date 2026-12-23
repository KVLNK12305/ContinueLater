import React, { useMemo, useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import { useLearningItems } from '../../hooks/useLearningItems';
import { generateMarkdownDigest } from '../../utils/resume';
import { durationLabel, plural, sourceLabel, timeLeftLabel } from '../../utils/format';
import { LearningObject } from '../../types/learning-object';
import { ResumeMarker } from '../../components/ResumeMarker';
import { useToast } from '../../components/Toast';

type SlotKey = 'any' | 'quick' | 'medium' | 'deep';

const SLOTS: { key: SlotKey; label: string; fits: (m: number) => boolean }[] = [
  { key: 'any', label: 'Any', fits: () => true },
  { key: 'quick', label: '15 min', fits: (m) => m <= 15 },
  { key: 'medium', label: '30 min', fits: (m) => m > 15 && m <= 30 },
  { key: 'deep', label: 'An hour+', fits: (m) => m > 30 }
];

const minutesLeft = (i: LearningObject) => i.estimatedRemainingMinutes || 5;

function stackName(item: LearningObject) {
  if (item.source === 'youtube') return 'Videos';
  if (item.source === 'github') return 'Code';
  if (item.source === 'substack') return 'Newsletters';
  if (item.source === 'pdf') return 'Papers and PDFs';
  if (item.source === 'wikipedia' || item.source === 'google-search') return 'Research';
  if (item.source === 'medium' || item.source === 'devto' || item.source === 'hashnode') return 'Articles';
  return 'Other reading';
}

/** Pick what to resume for the time available, and say why. */
function pick(queue: LearningObject[], slot: SlotKey): { item: LearningObject; why: string } | null {
  if (queue.length === 0) return null;
  const byLeft = [...queue].sort((a, b) => minutesLeft(a) - minutesLeft(b));
  if (slot === 'any') {
    return { item: byLeft[0], why: `Closest to done: ${timeLeftLabel(minutesLeft(byLeft[0])).toLowerCase()}` };
  }
  const s = SLOTS.find((x) => x.key === slot)!;
  const fits = queue.filter((i) => s.fits(minutesLeft(i)));
  if (fits.length > 0) {
    const best = slot === 'deep'
      ? [...fits].sort((a, b) => minutesLeft(b) - minutesLeft(a))[0]
      : [...fits].sort((a, b) => b.completionPercent - a.completionPercent)[0];
    return {
      item: best,
      why: slot === 'deep' ? 'The longest stretch in your queue' : `Fits in ${s.label} and you're furthest along`
    };
  }
  if (slot === 'deep') {
    const longest = byLeft[byLeft.length - 1];
    return { item: longest, why: `Nothing takes that long. Longest is ${durationLabel(minutesLeft(longest))}` };
  }
  return { item: byLeft[0], why: `Nothing fits in ${s.label}. Shortest is ${durationLabel(minutesLeft(byLeft[0]))}` };
}

export const AIPreview: React.FC = () => {
  const { items, resumeItem } = useLearningItems();
  const toast = useToast();
  const [slot, setSlot] = useState<SlotKey>('any');
  const [copied, setCopied] = useState(false);

  const queue = useMemo(
    () => items.filter((i) => i.status === 'unfinished' || i.status === 'snoozed' || i.status === 'active'),
    [items]
  );
  const choice = useMemo(() => pick(queue, slot), [queue, slot]);

  const stacks = useMemo(() => {
    const map = new Map<string, LearningObject[]>();
    for (const item of queue) map.set(stackName(item), [...(map.get(stackName(item)) || []), item]);
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [queue]);

  const total = queue.reduce((acc, i) => acc + minutesLeft(i), 0);

  const copyDigest = async () => {
    try {
      await navigator.clipboard.writeText(generateMarkdownDigest(items));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ message: "Couldn't copy to the clipboard" });
    }
  };

  return (
    <div className="page enter">
      <header className="page-head">
        <div>
          <h1 className="page-title">Planner</h1>
          <p className="page-sub">
            {queue.length > 0 ? `${plural(queue.length, 'item')} · ${durationLabel(total)} left in total` : 'Pick what fits the time you have'}
          </p>
        </div>
        <button type="button" className="btn btn-sm" onClick={copyDigest} title="Copy a Markdown digest for Notion or Obsidian">
          {copied ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />}
          {copied ? 'Copied' : 'Copy digest'}
        </button>
      </header>

      <div className="page-scroll">
        <div className="stack">
          <section aria-label="Time available">
            <div className="section-head">
              <h2 className="section-title">I have</h2>
            </div>
            <div className="seg" role="group" aria-label="Time available">
              {SLOTS.map((s) => (
                <button key={s.key} type="button" aria-pressed={slot === s.key} onClick={() => setSlot(s.key)}>
                  {s.label}
                </button>
              ))}
            </div>
          </section>

          {choice ? (
            <section className="panel pick" aria-label="Suggestion">
              <div className="section-label">
                <span>{sourceLabel(choice.item.source)}</span>
                <span className="mono">{timeLeftLabel(minutesLeft(choice.item))}</span>
              </div>
              <h3 className="pick-title">{choice.item.title}</h3>
              <p className="pick-why">{choice.why}</p>
              <div className="pick-foot">
                <ResumeMarker item={choice.item} />
                <button type="button" className="btn btn-primary" onClick={() => resumeItem(choice.item)}>
                  <Play size={14} strokeWidth={1.5} /> Resume
                </button>
              </div>
            </section>
          ) : (
            <p className="status-line">Nothing in the queue to plan yet</p>
          )}

          {stacks.length > 0 && (
            <section aria-label="By kind">
              <div className="section-head">
                <h2 className="section-title">By kind</h2>
              </div>
              <ul className="panel dl">
                {stacks.map(([name, list]) => (
                  <li key={name} className="dl-row">
                    <div>
                      <div>{name}</div>
                      <div className="dl-hint mono">
                        {plural(list.length, 'item')} · {durationLabel(list.reduce((a, i) => a + minutesLeft(i), 0))}
                      </div>
                    </div>
                    <button type="button" className="btn btn-sm" onClick={() => resumeItem(list[0])} title={list[0].title}>
                      Open latest
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
