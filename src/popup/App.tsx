import React, { useEffect, useState } from 'react';
import { TABS, TabNav, TabView } from '../components/TabNav';
import { ToastProvider } from '../components/Toast';
import { Dashboard } from './pages/Dashboard';
import { Timeline } from './pages/Timeline';
import { Insights } from './pages/Insights';
import { SettingsPage } from './pages/Settings';
import { AIPreview } from './pages/AIPreview';
import { useSettings } from '../hooks/useSettings';
import '../styles/global.css';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabView>('home');
  // Loading settings applies the saved theme to <html>.
  useSettings();

  useEffect(() => {
    // Ctrl/Cmd + 1..5 switches sections, in the order of the tab bar.
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const index = Number(e.key) - 1;
      if (Number.isInteger(index) && TABS[index]) {
        e.preventDefault();
        setActiveTab(TABS[index].key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <ToastProvider>
      <div className="app">
        <main className="app-main" key={activeTab}>
          {activeTab === 'home' && <Dashboard />}
          {activeTab === 'timeline' && <Timeline />}
          {activeTab === 'insights' && <Insights />}
          {activeTab === 'ai' && <AIPreview />}
          {activeTab === 'settings' && <SettingsPage />}
        </main>
        <TabNav activeTab={activeTab} onTabChange={setActiveTab} />
      </div>
    </ToastProvider>
  );
};
