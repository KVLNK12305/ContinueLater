import { useState, useEffect, useCallback, useRef } from 'react';
import { LearningObject } from '../types/learning-object';
import { LearningStore } from '../storage/learning-store';
import { sendCommand } from '../utils/commands-client';

export function useLearningItems() {
  const [items, setItems] = useState<LearningObject[]>([]);
  // True only until the first load: later refreshes keep the list on screen instead of flashing a placeholder.
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);

  const refreshItems = useCallback(async () => {
    try {
      const data = await LearningStore.getAll();
      if (mounted.current) setItems(data.filter((item) => item.status !== 'archived'));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    refreshItems();

    // Live updates, but only when the item list itself changed (not stats, settings or cooldowns).
    const handleStorageChange = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && LearningStore.KEY in changes) refreshItems();
    };
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(handleStorageChange);
      return () => {
        mounted.current = false;
        chrome.storage.onChanged.removeListener(handleStorageChange);
      };
    }
    return () => {
      mounted.current = false;
    };
  }, [refreshItems]);

  // The background opens the tab and updates the item, so this keeps working after the popup closes.
  const resumeItem = useCallback(async (item: LearningObject) => {
    await sendCommand({ type: 'RESUME_ITEM', id: item.id });
  }, []);

  const deleteItem = useCallback(async (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    const res = await sendCommand({ type: 'DELETE_ITEM', id });
    if (!res.ok) await refreshItems();
  }, [refreshItems]);

  const markCompleted = useCallback(async (item: LearningObject) => {
    await sendCommand({ type: 'COMPLETE_ITEM', id: item.id });
    await refreshItems();
  }, [refreshItems]);

  // Dismiss: out of the queue, still in history. Optimistic like delete.
  const dismissItem = useCallback(async (id: string) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, status: 'dismissed', scheduledTime: undefined } : i)));
    const res = await sendCommand({ type: 'DISMISS_ITEM', id });
    if (!res.ok) await refreshItems();
  }, [refreshItems]);

  const requeueItem = useCallback(async (id: string) => {
    await sendCommand({ type: 'REQUEUE_ITEM', id });
    await refreshItems();
  }, [refreshItems]);

  /** Undo: put back the item exactly as it was before a delete or dismiss. */
  const restoreItem = useCallback(async (snapshot: LearningObject) => {
    await sendCommand({ type: 'RESTORE_ITEM', item: snapshot });
    await refreshItems();
  }, [refreshItems]);

  const captureCurrentTab = useCallback(async (): Promise<boolean> => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      const res = await chrome.runtime.sendMessage({ type: 'CAPTURE_CURRENT_TAB' }).catch(() => null);
      await refreshItems();
      return res?.status === 'ok';
    }
    return false;
  }, [refreshItems]);

  return {
    items,
    loading,
    refreshItems,
    resumeItem,
    deleteItem,
    markCompleted,
    dismissItem,
    requeueItem,
    restoreItem,
    captureCurrentTab
  };
}
