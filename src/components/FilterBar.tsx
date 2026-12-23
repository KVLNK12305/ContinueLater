import React from 'react';
import { FilterCategory } from '../types/filters';

const CATEGORIES: { key: FilterCategory; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'watching', label: 'Watching' },
  { key: 'reading', label: 'Reading' },
  { key: 'articles', label: 'Articles' },
  { key: 'coding', label: 'Coding' },
  { key: 'github', label: 'GitHub' },
  { key: 'research', label: 'Research' },
  { key: 'newsletters', label: 'Newsletters' },
  { key: 'pdf', label: 'PDFs' }
];

interface FilterBarProps {
  activeCategory: FilterCategory;
  onSelectCategory: (cat: FilterCategory) => void;
  counts: Record<string, number>;
}

/** Only categories that have something in them are shown, plus the active one. */
export const FilterBar: React.FC<FilterBarProps> = ({ activeCategory, onSelectCategory, counts }) => {
  const visible = CATEGORIES.filter((c) => c.key === 'all' || c.key === activeCategory || (counts[c.key] || 0) > 0);
  if (visible.length <= 2 && activeCategory === 'all') return null;

  return (
    <div className="chips" role="group" aria-label="Filter by kind">
      {visible.map((cat) => (
        <button
          key={cat.key}
          type="button"
          className="chip"
          aria-pressed={activeCategory === cat.key}
          onClick={() => onSelectCategory(cat.key)}
        >
          {cat.label}
          <span className="chip-count">{counts[cat.key] || 0}</span>
        </button>
      ))}
    </div>
  );
};
