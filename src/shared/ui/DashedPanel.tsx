import React from 'react';
import { CornerOrnaments, FourPointStar } from './Ornaments';

interface DashedPanelProps {
  children: React.ReactNode;
  className?: string;
  label?: string;
}

export function DashedPanel({ children, className = '', label }: DashedPanelProps) {
  return (
    <section className={`ornate-panel p-5 ${className}`}>
      <CornerOrnaments />
      {label && (
        <div className="mb-3 flex items-center gap-2 border-b border-[var(--border-hairline)] pb-2">
          <FourPointStar size={9} />
          <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
            {label}
          </span>
        </div>
      )}
      {children}
    </section>
  );
}
