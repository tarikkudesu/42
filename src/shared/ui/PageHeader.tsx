import React from 'react';
import { FourPointStar } from './Ornaments';

interface PageHeaderProps {
  title: string;
  description: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <FourPointStar size={12} />
          <h1 className="font-serif text-2xl font-semibold tracking-wide text-[var(--text-primary)]">
            {title}
          </h1>
        </div>
        <p className="mt-1 pl-[22px] text-sm text-[var(--text-secondary)]">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
