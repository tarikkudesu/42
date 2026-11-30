import React from 'react';

type LabelChipTone = 'default' | 'accent' | 'muted';

interface LabelChipProps {
	children: React.ReactNode;
	onClick?: () => void;
	actionable?: boolean;
	tone?: LabelChipTone;
	className?: string;
}

const TONE_CLASSES: Record<LabelChipTone, string> = {
	default: 'bg-[var(--bg-chip)] text-[var(--text-primary)]',
	accent: 'bg-[var(--accent)] text-[var(--accent-contrast)]',
	muted: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
};

export function LabelChip({ children, onClick, actionable = false, tone = 'default', className = '' }: LabelChipProps) {
	const showArrow = Boolean(onClick) || actionable;
	const baseClass = `inline-flex items-center gap-1.5 rounded-none px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] leading-tight whitespace-nowrap shrink-0 transition-colors ${TONE_CLASSES[tone]} ${className}`;

	if (onClick) {
		return (
			<button
				type="button"
				onClick={onClick}
				className={`${baseClass} cursor-pointer hover:bg-[var(--text-primary)] hover:text-[var(--bg-canvas)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]`}
			>
				<span>{children}</span>
				<span aria-hidden="true" className="font-normal">
					→
				</span>
			</button>
		);
	}

	return (
		<span className={baseClass}>
			<span>{children}</span>
			{showArrow && (
				<span aria-hidden="true" className="font-normal">
					→
				</span>
			)}
		</span>
	);
}
