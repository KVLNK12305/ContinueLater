import React, { forwardRef } from 'react';
import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}

export const SearchBar = forwardRef<HTMLInputElement, SearchBarProps>(({ value, onChange, placeholder = 'Search' }, ref) => (
  <div className="search" role="search">
    <Search size={16} strokeWidth={1.5} className="search-icon" aria-hidden="true" />
    <input
      ref={ref}
      type="search"
      className="input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && value) {
          e.preventDefault();
          onChange('');
        }
      }}
      placeholder={placeholder}
      aria-label="Search the queue"
    />
    {value && (
      <button type="button" className="icon-btn search-clear" onClick={() => onChange('')} aria-label="Clear search">
        <X size={14} strokeWidth={1.5} />
      </button>
    )}
  </div>
));

SearchBar.displayName = 'SearchBar';
