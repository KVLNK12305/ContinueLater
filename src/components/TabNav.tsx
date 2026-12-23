import React from 'react';
import { BarChart3, Clock, Compass, Home, Settings } from 'lucide-react';

export type TabView = 'home' | 'timeline' | 'insights' | 'settings' | 'ai';

export const TABS: { key: TabView; label: string; Icon: typeof Home }[] = [
  { key: 'home', label: 'Queue', Icon: Home },
  { key: 'timeline', label: 'History', Icon: Clock },
  { key: 'insights', label: 'Insights', Icon: BarChart3 },
  { key: 'ai', label: 'Planner', Icon: Compass },
  { key: 'settings', label: 'Settings', Icon: Settings }
];

interface TabNavProps {
  activeTab: TabView;
  onTabChange: (tab: TabView) => void;
}

export const TabNav: React.FC<TabNavProps> = ({ activeTab, onTabChange }) => (
  <nav className="tabnav" aria-label="Sections">
    {TABS.map(({ key, label, Icon }, i) => (
      <button
        key={key}
        type="button"
        className="tab"
        aria-current={activeTab === key ? 'page' : undefined}
        title={`${label} (Ctrl+${i + 1})`}
        onClick={() => onTabChange(key)}
      >
        <Icon size={16} strokeWidth={1.5} />
        {label}
      </button>
    ))}
  </nav>
);

export default TabNav;
