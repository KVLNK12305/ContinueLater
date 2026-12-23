import { useState, useEffect, useCallback } from 'react';
import { UserStats, INITIAL_STATS } from '../types/stats';
import { StatsStore } from '../storage/stats-store';

export function useStats() {
  const [stats, setStats] = useState<UserStats>(INITIAL_STATS);
  const [loading, setLoading] = useState(true);

  const refreshStats = useCallback(async () => {
    const s = await StatsStore.get();
    setStats(s);
    setLoading(false);
  }, []);

  useEffect(() => {
    refreshStats();
    // XP, streak and badges change in the background while the popup is open.
    const onChange = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && StatsStore.KEY in changes) refreshStats();
    };
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(onChange);
      return () => chrome.storage.onChanged.removeListener(onChange);
    }
  }, [refreshStats]);

  return { stats, loading, refreshStats };
}
