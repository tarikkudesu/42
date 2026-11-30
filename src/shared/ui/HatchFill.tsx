import { useId } from 'react';

export function HatchPatternDefs({ prefix, pitch = 5 }: { prefix: string; pitch?: number }) {
	return (
		<defs>
			<pattern id={`${prefix}-ink`} width={pitch} height={pitch} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
				<line x1="0" y1="0" x2="0" y2={pitch} stroke="var(--hatch-ink)" strokeWidth="1" />
			</pattern>
			<pattern id={`${prefix}-muted`} width={pitch} height={pitch} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
				<line x1="0" y1="0" x2="0" y2={pitch} stroke="var(--hatch-muted)" strokeWidth="1" />
			</pattern>
			<pattern id={`${prefix}-accent`} width={pitch} height={pitch} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
				<line x1="0" y1="0" x2="0" y2={pitch} stroke="var(--hatch-accent)" strokeWidth="1.25" />
			</pattern>
		</defs>
	);
}

interface HatchFillProps {
	value: number;
	max?: number;
	projectedValue?: number;
	height?: number;
	tone?: 'ink' | 'accent';
	label?: string;
	valueLabel?: string;
	className?: string;
}

export function HatchFill({
	value,
	max = 100,
	projectedValue,
	height = 14,
	tone = 'ink',
	label,
	valueLabel,
	className = '',
}: HatchFillProps) {
	const uid = useId().replace(/:/g, '');
	const safeMax = max > 0 ? max : 100;
	const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
	const projPct = projectedValue !== undefined ? Math.max(pct, Math.min(100, (projectedValue / safeMax) * 100)) : pct;

	return (
		<div className={`w-full ${className}`}>
			{(label || valueLabel) && (
				<div className="mb-1.5 flex items-baseline justify-between gap-2 font-mono text-[11px]">
					{label && <span className="uppercase tracking-[0.06em] text-[var(--text-secondary)]">{label}</span>}
					{valueLabel && <span className="text-[var(--text-primary)] tabular-nums">{valueLabel}</span>}
				</div>
			)}
			<div className="border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-[2px]">
				<svg width="100%" height={height} aria-hidden="true" className="block overflow-hidden">
					<HatchPatternDefs prefix={`hf-${uid}`} pitch={5} />
					{/* Background subtle track hatching */}
					<rect x="0" y="0" width="100%" height={height} fill={`url(#hf-${uid}-muted)`} />
					{/* Projected extension */}
					{projPct > pct && (
						<rect
							x={`${pct}%`}
							y="0"
							width={`${projPct - pct}%`}
							height={height}
							fill={`url(#hf-${uid}-accent)`}
							className="animate-hatch-ease"
						/>
					)}
					{/* Active hatched progress fill */}
					{pct > 0 && (
						<rect
							x="0"
							y="0"
							width={`${pct}%`}
							height={height}
							fill={`url(#hf-${uid}-${tone})`}
							className="animate-hatch-ease"
						/>
					)}
					{/* End hairline tick */}
					{pct > 0 && pct < 100 && (
						<line x1={`${pct}%`} y1="0" x2={`${pct}%`} y2={height} stroke="var(--border-strong)" strokeWidth="1" />
					)}
				</svg>
			</div>
		</div>
	);
}
