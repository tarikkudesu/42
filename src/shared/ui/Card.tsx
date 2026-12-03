import React from 'react';
import { CornerOrnaments, FourPointStar } from './Ornaments';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  ornate?: boolean;
}

export function Card({ children, className = '', ornate = true }: CardProps) {
  return (
    <div className={`ornate-panel ${className}`}>
      {ornate && <CornerOrnaments />}
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] px-5 py-3.5">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <FourPointStar size={9} />
          <h2 className="truncate font-serif text-sm font-semibold tracking-wide text-[var(--text-primary)]">
            {title}
          </h2>
        </div>
        {subtitle && (
          <p className="mt-0.5 truncate pl-[17px] text-xs text-[var(--text-secondary)]">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
