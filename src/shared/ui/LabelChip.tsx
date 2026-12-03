import React from 'react';
import { FourPointStar } from './Ornaments';

type LabelChipTone = 'default' | 'accent' | 'muted' | 'violet';

interface LabelChipProps {
  children: React.ReactNode;
  onClick?: () => void;
  actionable?: boolean;
  tone?: LabelChipTone;
  className?: string;
}

const TONE_CLASSES: Record<LabelChipTone, string> = {
  default: 'cream-pill text-[var(--text-primary)]',
  accent: 'rarity-gold-badge rounded-full hover:bg-[var(--bg-pill-hover)]',
  muted: 'rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
  violet:
    'rounded-full border border-[var(--rarity-violet-border)] bg-[var(--rarity-violet-bg)] text-[var(--rarity-violet)] hover:border-[var(--rarity-violet)]',
};

export function LabelChip({
  children,
  onClick,
  actionable = false,
  tone = 'default',
  className = '',
}: LabelChipProps) {
  const showArrow = Boolean(onClick) || actionable;
  const baseClass = `inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.09em] leading-tight whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClass} cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-outline)]`}
      >
        <FourPointStar size={8} tone={tone === 'accent' ? 'ink' : tone === 'violet' ? 'violet' : 'gold'} />
        <span>{children}</span>
        <span aria-hidden="true" className="text-[11px] opacity-80">
          ›
        </span>
      </button>
    );
  }

  return (
    <span className={baseClass}>
      <FourPointStar size={8} tone={tone === 'accent' ? 'ink' : tone === 'violet' ? 'violet' : 'gold'} />
      <span>{children}</span>
      {showArrow && (
        <span aria-hidden="true" className="text-[11px] opacity-80">
          ›
        </span>
      )}
    </span>
  );
}
