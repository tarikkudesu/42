import React from 'react';

type Tone = 'neutral' | 'accent' | 'violet' | 'gold' | 'success' | 'warning' | 'danger';

const TONE_CLASSES: Record<Tone, string> = {
  neutral:
    'border-[var(--border-hairline)] bg-[var(--bg-chip)] text-[var(--text-secondary)]',
  accent:
    'border-[var(--rarity-violet-border)] bg-[var(--rarity-violet-bg)] text-[var(--rarity-violet)]',
  violet:
    'border-[var(--rarity-violet-border)] bg-[var(--rarity-violet-bg)] text-[var(--rarity-violet)]',
  gold:
    'rarity-gold-badge font-semibold',
  success:
    'border-[var(--status-success)]/35 bg-[var(--status-success-bg)] text-[var(--status-success)]',
  warning:
    'border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
  danger:
    'border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] text-[var(--status-danger)]',
};

export function StatusTag({
  tone = 'neutral',
  children,
}: {
  tone?: Tone;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-medium whitespace-nowrap ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}
