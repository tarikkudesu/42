import React from 'react';

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

const TONE_CLASSES: Record<Tone, string> = {
	neutral: 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
	accent: 'border-[var(--accent)]/30 bg-[var(--accent-subtle)] text-[var(--accent)]',
	success: 'border-[var(--status-success)]/30 bg-[var(--status-success-bg)] text-[var(--status-success)]',
	warning: 'border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
	danger: 'border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] text-[var(--status-danger)]',
};

export function StatusTag({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
	return (
		<span
			className={`inline-flex items-center rounded-[2px] border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONE_CLASSES[tone]}`}
		>
			{children}
		</span>
	);
}
