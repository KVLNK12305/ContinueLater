import { useState, useEffect } from 'react';
import { UserSettings, DEFAULT_SETTINGS } from '../types/settings';
import { SettingsStore } from '../storage/settings-store';

function applyThemeAttribute(theme: UserSettings['theme']) {
  const resolved =
    theme === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : theme;
  document.documentElement.setAttribute('data-theme', resolved);
}

export function useSettings() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    SettingsStore.get().then((s) => {
      setSettings(s);
      setLoading(false);
      applyThemeAttribute(s.theme);
    });
  }, []);

  const updateSettings = async (partial: Partial<UserSettings>) => {
    const updated = await SettingsStore.update(partial);
    setSettings(updated);
    if (partial.theme) {
      applyThemeAttribute(partial.theme);
    }
  };

  return { settings, loading, updateSettings };
}
