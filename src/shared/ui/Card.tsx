import React from 'react';

interface CardProps {
	children: React.ReactNode;
	className?: string;
}

export function Card({ children, className = '' }: CardProps) {
	return <div className={`rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-canvas)] ${className}`}>{children}</div>;
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
	return (
		<div className="flex items-center justify-between gap-4 border-b border-[var(--border-default)] px-4 py-3">
			<div className="min-w-0">
				<h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">{title}</h2>
				{subtitle && <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{subtitle}</p>}
			</div>
			{action && <div className="shrink-0">{action}</div>}
		</div>
	);
}
