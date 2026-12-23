import React, { useState, useEffect } from 'react';
import { useSettings } from '../../hooks/useSettings';
import { LearningStore } from '../../storage/learning-store';
import { sendCommand } from '../../utils/commands-client';
import { generateMarkdownDigest } from '../../utils/resume';
import { Download, Upload, ShieldAlert, FileText, Trash2 } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { ScheduleOption } from '../../types/enums';
import { UserSettings } from '../../types/settings';

function downloadFile(contents: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  // Give the download a moment to start before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings } = useSettings();
  const toast = useToast();
  const [storageUsage, setStorageUsage] = useState({ bytes: 0, percent: 0 });
  const [shortcut, setShortcut] = useState('Ctrl+Shift+L');

  // Fetch current storage usage and keyboard shortcut
  const loadStats = () => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      if (typeof chrome.storage.local.getBytesInUse === 'function') {
        chrome.storage.local.getBytesInUse(null, (bytes) => {
          const quota = 10485760; // 10MB quota ceiling
          setStorageUsage({ bytes: bytes || 0, percent: Math.round(((bytes || 0) / quota) * 100) });
        });
      } else {
        // Fallback for Firefox or browsers where getBytesInUse is unavailable
        chrome.storage.local.get(null, (items) => {
          const bytes = new Blob([JSON.stringify(items || {})]).size;
          const quota = 10485760;
          setStorageUsage({ bytes, percent: Math.round((bytes / quota) * 100) });
        });
      }

      if (chrome.commands?.getAll) {
        chrome.commands.getAll((commands) => {
          const cmd = commands.find(c => c.name === 'open-dashboard');
          if (cmd?.shortcut) {
            setShortcut(cmd.shortcut);
          }
        });
      }
    } else {
      // LocalStorage fallback for dev/testing
      const serialized = JSON.stringify(localStorage);
      const bytes = serialized.length;
      const quota = 10485760;
      setStorageUsage({ bytes, percent: Math.round((bytes / quota) * 100) });
    }
  };

  useEffect(() => {
    loadStats();
  }, [settings]);

  const handleExport = async () => {
    const items = await LearningStore.getAll();
    downloadFile(
      JSON.stringify({ schemaVersion: 2, settings, items }, null, 2),
      'application/json',
      `continue-later-backup-${new Date().toISOString().split('T')[0]}.json`
    );
  };

  const handleExportMarkdown = async () => {
    const items = await LearningStore.getAll();
    downloadFile(
      generateMarkdownDigest(items),
      'text/markdown',
      `continue-later-digest-${new Date().toISOString().split('T')[0]}.md`
    );
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = JSON.parse(evt.target?.result as string);
        const res = await sendCommand({ type: 'IMPORT_ITEMS', items: data?.items });
        if (!res.ok) {
          toast({ message: `Import failed: ${res.error}` });
          return;
        }
        const skipped = res.skipped ? `, ${res.skipped} skipped` : '';
        toast({ message: `Imported ${res.imported === 1 ? '1 item' : `${res.imported} items`}${skipped}` });
      } catch {
        toast({ message: "That file isn't a ContinueLater backup" });
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleExportAndClear = async () => {
    const confirmClear = confirm('Download a backup of everything, then delete all items from this browser?');
    if (!confirmClear) return;

    // 1. Export
    const items = await LearningStore.getAll();
    const backupData = {
      schemaVersion: 2,
      settings,
      items
    };
    downloadFile(
      JSON.stringify(backupData, null, 2),
      'application/json',
      `continue-later-export-clear-${new Date().toISOString().split('T')[0]}.json`
    );

    // 2. Clear
    const res = await sendCommand({ type: 'CLEAR_ALL_ITEMS' });
    if (!res.ok) {
      toast({ message: `Could not clear: ${res.error}` });
      return;
    }
    toast({ message: 'Backup downloaded and items cleared' });
    loadStats();
  };

  const handleToggleCaptureAny = async (checked: boolean) => {
    if (checked) {
      if (typeof chrome !== 'undefined' && chrome.permissions?.request) {
        try {
          const granted = await chrome.permissions.request({
            origins: ['https://*/*', 'http://*/*', 'file://*/*']
          });
          if (granted) {
            await updateSettings({ captureOnAnySite: true });
            // Send runtime message to background script to register content script immediately
            chrome.runtime.sendMessage({ type: 'REFRESH_DYNAMIC_SCRIPTS' }).catch(() => {});
          } else {
            toast({ message: 'Access to all sites was not granted' });
          }
        } catch (err) {
          console.error(err);
        }
      } else {
        await updateSettings({ captureOnAnySite: true });
      }
    } else {
      if (typeof chrome !== 'undefined' && chrome.permissions?.remove) {
        await chrome.permissions.remove({
          origins: ['https://*/*', 'http://*/*', 'file://*/*']
        }).catch(() => {});
      }
      await updateSettings({ captureOnAnySite: false });
      // Send runtime message to background script to unregister content script immediately
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ type: 'REFRESH_DYNAMIC_SCRIPTS' }).catch(() => {});
      }
    }
  };

  const handleOpenShortcuts = () => {
    const isFirefox = typeof navigator !== 'undefined' && /firefox|fxios/i.test(navigator.userAgent);
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.create({ url: isFirefox ? 'about:addons' : 'chrome://extensions/shortcuts' });
    } else {
      toast({ message: isFirefox ? 'Open about:addons to change it' : 'Open chrome://extensions/shortcuts to change it' });
    }
  };

  const switchRow = (label: string, hint: string | null, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="dl-row">
      <span>
        <span className="dl-label">{label}</span>
        {hint && <span className="dl-hint">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );

  const threshold = (key: keyof typeof settings.thresholds, label: string, fallback: number) => (
    <div>
      <label className="field-label" htmlFor={`th-${key}`}>{label}</label>
      <input
        id={`th-${key}`}
        type="number"
        min={50}
        max={100}
        className="input num"
        value={settings.thresholds[key]}
        onChange={(e) => {
          const v = Math.min(100, Math.max(50, parseInt(e.target.value, 10) || fallback));
          updateSettings({ thresholds: { ...settings.thresholds, [key]: v } });
        }}
      />
    </div>
  );

  return (
    <div className="page enter">
      <header className="page-head">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Stored on this device only</p>
        </div>
      </header>

      <div className="page-scroll">
        <div className="stack">
          {storageUsage.percent >= 80 && (
            <div className="banner" role="alert">
              <ShieldAlert size={16} strokeWidth={1.5} />
              <span>
                Storage is {storageUsage.percent}% full ({Math.round(storageUsage.bytes / 1024)} KB). Export your data and clear it to keep tracking.
              </span>
            </div>
          )}

          <section aria-labelledby="set-look">
            <div className="section-head"><h2 id="set-look" className="section-title">Appearance</h2></div>
            <div className="seg" role="group" aria-labelledby="set-look">
              {THEMES.map((t) => (
                <button key={t.key} type="button" aria-pressed={settings.theme === t.key} onClick={() => updateSettings({ theme: t.key })}>
                  {t.label}
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="set-capture">
            <div className="section-head"><h2 id="set-capture" className="section-title">Tracking and reminders</h2></div>
            <div className="panel dl">
              {switchRow('Track any website', 'Asks your browser for access to all sites', settings.captureOnAnySite || false, handleToggleCaptureAny)}
              {switchRow('Reminder notifications', null, settings.enableNotifications !== false, (v) => updateSettings({ enableNotifications: v }))}
              <div className="dl-row">
                <label className="dl-label" htmlFor="set-idle">Pause after inactivity</label>
                <select
                  id="set-idle"
                  className="select select-sm"
                  value={settings.idleTimeoutMinutes || 5}
                  onChange={(e) => updateSettings({ idleTimeoutMinutes: parseInt(e.target.value, 10) || 5 })}
                >
                  {[3, 5, 10, 15].map((m) => <option key={m} value={m}>{m} min</option>)}
                </select>
              </div>
              <div className="dl-row">
                <label className="dl-label" htmlFor="set-remind">Suggested reminder</label>
                <select
                  id="set-remind"
                  className="select select-sm"
                  value={settings.defaultReminderSchedule}
                  onChange={(e) => updateSettings({ defaultReminderSchedule: e.target.value as ScheduleOption })}
                >
                  <option value="after_lunch">After lunch</option>
                  <option value="this_evening">This evening</option>
                  <option value="tomorrow">Tomorrow</option>
                  <option value="weekend">This weekend</option>
                  <option value="next_monday">Next Monday</option>
                </select>
              </div>
            </div>
          </section>

          <section aria-labelledby="set-finish">
            <div className="section-head"><h2 id="set-finish" className="section-title">Finishing</h2></div>
            <div className="panel">
              <div className="dl">
                {switchRow('Archive finished items', 'Hides them from History', settings.enableAutoArchive !== false, (v) => updateSettings({ enableAutoArchive: v }))}
                {settings.enableAutoArchive !== false && (
                  <div className="dl-row">
                    <label className="dl-label" htmlFor="set-archive">Archive after</label>
                    <select
                      id="set-archive"
                      className="select select-sm"
                      value={settings.autoArchiveDays}
                      onChange={(e) => updateSettings({ autoArchiveDays: parseInt(e.target.value, 10) || 7 })}
                    >
                      {[1, 3, 7, 14, 30].map((d) => <option key={d} value={d}>{d === 1 ? '1 day' : `${d} days`}</option>)}
                    </select>
                  </div>
                )}
                <div className="dl-row">
                  <span>
                    <span className="dl-label">Counts as finished at</span>
                    <span className="dl-hint">Percent watched or read</span>
                  </span>
                </div>
              </div>
              <div className="thresholds">
                {threshold('youtube', 'Videos', 90)}
                {threshold('article', 'Articles', 95)}
                {threshold('github', 'GitHub', 95)}
                {threshold('pdf', 'PDFs', 95)}
              </div>
            </div>
          </section>

          <section aria-labelledby="set-data">
            <div className="section-head">
              <h2 id="set-data" className="section-title">Your data</h2>
              <span className="section-note mono">{Math.max(1, Math.round(storageUsage.bytes / 1024))} KB used</span>
            </div>
            <div className="panel panel-pad stack-sm">
              <div className="btn-row">
                <button type="button" className="btn" onClick={handleExport} title="Full backup as JSON">
                  <Download size={14} strokeWidth={1.5} /> Backup
                </button>
                <button type="button" className="btn" onClick={handleExportMarkdown} title="Markdown digest">
                  <FileText size={14} strokeWidth={1.5} /> Digest
                </button>
                <label className="btn" title="Restore from a JSON backup">
                  <Upload size={14} strokeWidth={1.5} /> Import
                  <input type="file" accept=".json,application/json" onChange={handleImport} className="sr-only" />
                </label>
              </div>
              <button type="button" className="btn btn-block btn-danger" onClick={handleExportAndClear}>
                <Trash2 size={14} strokeWidth={1.5} /> Back up and clear everything
              </button>
            </div>
          </section>

          <section aria-labelledby="set-keys">
            <div className="section-head"><h2 id="set-keys" className="section-title">Keyboard</h2></div>
            <div className="panel dl">
              <div className="dl-row">
                <span className="dl-label">Open ContinueLater</span>
                <span className="key-group">
                  <kbd className="kbd">{shortcut}</kbd>
                  <button type="button" className="btn btn-sm btn-quiet" onClick={handleOpenShortcuts}>Change</button>
                </span>
              </div>
              <div className="dl-row">
                <span className="dl-label">Switch sections</span>
                <span className="key-group"><kbd className="kbd">Ctrl</kbd><kbd className="kbd">1–5</kbd></span>
              </div>
              <div className="dl-row">
                <span className="dl-label">Search the queue</span>
                <kbd className="kbd">/</kbd>
              </div>
              <div className="dl-row">
                <span className="dl-label">Move between items</span>
                <span className="key-group"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd></span>
              </div>
              <div className="dl-row">
                <span className="dl-label">Delete the focused item</span>
                <kbd className="kbd">Del</kbd>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

const THEMES: { key: UserSettings['theme']; label: string }[] = [
  { key: 'retro', label: 'Paper' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
  { key: 'system', label: 'System' }
];
