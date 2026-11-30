import React from 'react';

interface PageHeaderProps {
	title: string;
	description: string;
	actions?: React.ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
	return (
		<div className="flex flex-col justify-between gap-4 border-b border-[var(--border-default)] pb-4 sm:flex-row sm:items-end">
			<div className="min-w-0">
				<h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">{title}</h1>
				<p className="mt-1 text-sm text-[var(--text-secondary)]">{description}</p>
			</div>
			{actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
		</div>
	);
}
