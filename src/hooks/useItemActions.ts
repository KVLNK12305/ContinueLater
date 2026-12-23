import { useCallback } from 'react';
import { LearningObject } from '../types/learning-object';
import { useToast } from '../components/Toast';
import { generateGoogleCalendarUrl } from '../utils/calendar';
import { generateMailtoUrl } from '../utils/email';
import { useLearningItems } from './useLearningItems';

const shortTitle = (t: string) => (t.length > 40 ? `${t.slice(0, 38).trimEnd()}…` : t);

/** Row actions shared by the queue and the history, with undo for the destructive ones. */
export function useItemActions(api: ReturnType<typeof useLearningItems>) {
  const toast = useToast();
  const { deleteItem, dismissItem, markCompleted, requeueItem, restoreItem, resumeItem } = api;

  const remove = useCallback(async (item: LearningObject) => {
    const snapshot = { ...item };
    await deleteItem(item.id);
    toast({ message: `Deleted “${shortTitle(item.title)}”`, actionLabel: 'Undo', onAction: () => restoreItem(snapshot) });
  }, [deleteItem, restoreItem, toast]);

  const dismiss = useCallback(async (item: LearningObject) => {
    const snapshot = { ...item };
    await dismissItem(item.id);
    toast({ message: 'Dismissed, still in History', actionLabel: 'Undo', onAction: () => restoreItem(snapshot) });
  }, [dismissItem, restoreItem, toast]);

  const complete = useCallback(async (item: LearningObject) => {
    await markCompleted(item);
    toast({ message: 'Marked as done', actionLabel: 'Back to queue', onAction: () => requeueItem(item.id) });
  }, [markCompleted, requeueItem, toast]);

  const requeue = useCallback(async (item: LearningObject) => {
    await requeueItem(item.id);
    toast({ message: 'Back in the queue' });
  }, [requeueItem, toast]);

  const addToCalendar = useCallback((item: LearningObject) => {
    const url = generateGoogleCalendarUrl(item);
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) chrome.tabs.create({ url });
    else window.open(url, '_blank', 'noopener');
  }, []);

  const email = useCallback((item: LearningObject) => {
    window.open(generateMailtoUrl(item), '_self');
  }, []);

  return { resume: resumeItem, remove, dismiss, complete, requeue, addToCalendar, email };
}
