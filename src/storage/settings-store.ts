import { UserSettings, DEFAULT_SETTINGS } from '../types/settings';

const SETTINGS_KEY = 'continue_later_settings';

export class SettingsStore {
  static readonly KEY = SETTINGS_KEY;

  static async get(): Promise<UserSettings> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get([SETTINGS_KEY], (res) => {
          resolve(res[SETTINGS_KEY] ? { ...DEFAULT_SETTINGS, ...res[SETTINGS_KEY] } : DEFAULT_SETTINGS);
        });
      });
    }
    try {
      const raw = typeof localStorage !== 'undefined' && typeof localStorage?.getItem === 'function'
        ? localStorage.getItem(SETTINGS_KEY)
        : null;
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  static async update(partial: Partial<UserSettings>): Promise<UserSettings> {
    const current = await this.get();
    const updated = { ...current, ...partial };
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await new Promise<void>((resolve) => {
        chrome.storage.local.set({ [SETTINGS_KEY]: updated }, () => resolve());
      });
    } else if (typeof localStorage !== 'undefined' && typeof localStorage?.setItem === 'function') {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors in restricted environments
      }
    }
    return updated;
  }
}
