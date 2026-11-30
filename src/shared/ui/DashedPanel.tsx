import React from 'react';

interface DashedPanelProps {
	children: React.ReactNode;
	className?: string;
	label?: string;
}

export function DashedPanel({ children, className = '', label }: DashedPanelProps) {
	return (
		<section className={`border border-dashed border-[var(--border-dashed)] bg-[var(--bg-canvas)] p-5 ${className}`}>
			{label && (
				<div className="mb-3 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">{label}</div>
			)}
			{children}
		</section>
	);
}
