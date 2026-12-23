import React from 'react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  children?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description, children }) => (
  <div className="empty">
    {icon}
    <h3 className="empty-title">{title}</h3>
    <p className="empty-text">{description}</p>
    {children}
  </div>
);
