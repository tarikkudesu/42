import React from 'react';
import { LabelChip } from './LabelChip';
import { SquareNode } from './LeaderLine';

interface CalloutProps {
	label: string;
	headline: React.ReactNode;
	description?: React.ReactNode;
	meta?: React.ReactNode;
	onNavigate?: () => void;
	active?: boolean;
	align?: 'left' | 'right';
	children?: React.ReactNode;
	className?: string;
}

export function Callout({
	label,
	headline,
	description,
	meta,
	onNavigate,
	active = false,
	align = 'left',
	children,
	className = '',
}: CalloutProps) {
	const isRight = align === 'right';

	return (
		<article className={`flex flex-col ${isRight ? 'lg:items-end lg:text-right' : 'items-start text-left'} ${className}`}>
			<div className={`flex items-center gap-2 ${isRight ? 'lg:flex-row-reverse' : ''}`}>
				<SquareNode accent={active} size={6} className="lg:hidden" />
				<LabelChip onClick={onNavigate} tone={active ? 'accent' : 'default'}>
					{label}
				</LabelChip>
			</div>

			<div className="mt-2.5 font-serif text-xl font-medium leading-snug text-[var(--text-primary)] tabular-nums">{headline}</div>

			{description && (
				<p className="mt-1 max-w-[34ch] font-serif text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
			)}

			{meta && (
				<div className="mt-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)] tabular-nums">{meta}</div>
			)}

			{children && <div className="mt-3 w-full max-w-[260px]">{children}</div>}
		</article>
	);
}
