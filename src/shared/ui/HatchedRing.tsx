import { useId } from 'react';
import { HatchPatternDefs } from './HatchFill';

export interface RingAnchorNode {
	angleDeg: number;
	accent?: boolean;
}

interface HatchedRingProps {
	progress: number;
	projectedProgress?: number;
	centerPrimary: string;
	centerLabel: string;
	centerSub?: string;
	size?: number;
	anchors?: RingAnchorNode[];
	className?: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
	const rad = ((angleDeg - 90) * Math.PI) / 180;
	return {
		x: cx + r * Math.cos(rad),
		y: cy + r * Math.sin(rad),
	};
}

function describeAnnularSector(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number): string {
	const clampedSpan = Math.max(0.01, Math.min(359.99, endDeg - startDeg));
	const actualEnd = startDeg + clampedSpan;
	const largeArc = clampedSpan > 180 ? 1 : 0;

	const p1 = polarToCartesian(cx, cy, rOuter, startDeg);
	const p2 = polarToCartesian(cx, cy, rOuter, actualEnd);
	const p3 = polarToCartesian(cx, cy, rInner, actualEnd);
	const p4 = polarToCartesian(cx, cy, rInner, startDeg);

	return [
		`M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
		`A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
		`L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
		`A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
		'Z',
	].join(' ');
}

export function HatchedRing({
	progress,
	projectedProgress,
	centerPrimary,
	centerLabel,
	centerSub,
	size = 300,
	anchors = [],
	className = '',
}: HatchedRingProps) {
	const uid = useId().replace(/:/g, '');
	const cx = size / 2;
	const cy = size / 2;
	const rCalibration = size * 0.46;
	const rOuter = size * 0.41;
	const rInner = size * 0.305;
	const rInnerHairline = size * 0.27;

	const safeProgress = Math.max(0, Math.min(1, progress));
	const safeProjected = projectedProgress !== undefined ? Math.max(safeProgress, Math.min(1, projectedProgress)) : safeProgress;

	const activeDeg = safeProgress * 360;
	const projectedDeg = safeProjected * 360;

	// 24 calibration ticks around perimeter
	const ticks = Array.from({ length: 24 }, (_, idx) => {
		const angle = idx * 15;
		const isCardinal = idx % 6 === 0;
		const pStart = polarToCartesian(cx, cy, rCalibration - (isCardinal ? 7 : 3.5), angle);
		const pEnd = polarToCartesian(cx, cy, rCalibration, angle);
		return { pStart, pEnd, isCardinal, angle };
	});

	return (
		<div className={`relative inline-flex items-center justify-center ${className}`}>
			<svg
				width={size}
				height={size}
				viewBox={`0 0 ${size} ${size}`}
				role="img"
				aria-label={`${centerLabel}: ${centerPrimary}`}
				className="block overflow-visible"
			>
				<HatchPatternDefs prefix={`ring-${uid}`} pitch={5} />

				{/* Outer dashed calibration ring */}
				<circle cx={cx} cy={cy} r={rCalibration} fill="none" stroke="var(--border-dashed)" strokeWidth="1" strokeDasharray="3 3" />

				{/* Radial hairline calibration ticks */}
				{ticks.map((t) => (
					<line
						key={t.angle}
						x1={t.pStart.x}
						y1={t.pStart.y}
						x2={t.pEnd.x}
						y2={t.pEnd.y}
						stroke={t.isCardinal ? 'var(--border-strong)' : 'var(--border-hairline)'}
						strokeWidth="1"
					/>
				))}

				{/* Base subtle engraved track across full 360 */}
				<path
					d={describeAnnularSector(cx, cy, rInner, rOuter, 0, 359.9)}
					fill={`url(#ring-${uid}-muted)`}
					stroke="var(--border-hairline)"
					strokeWidth="1"
				/>

				{/* Projected gain hatched arc (accent hatching) */}
				{projectedDeg > activeDeg + 1 && (
					<path
						d={describeAnnularSector(cx, cy, rInner, rOuter, activeDeg, projectedDeg)}
						fill={`url(#ring-${uid}-accent)`}
						stroke="var(--accent)"
						strokeWidth="1"
						strokeDasharray="3 2"
						className="animate-hatch-ease"
					/>
				)}

				{/* Active progress engraved hatched arc */}
				{activeDeg > 0.5 && (
					<path
						d={describeAnnularSector(cx, cy, rInner, rOuter, 0, activeDeg)}
						fill={`url(#ring-${uid}-ink)`}
						stroke="var(--border-strong)"
						strokeWidth="1"
						className="animate-hatch-ease"
					/>
				)}

				{/* Inner structural hairline */}
				<circle cx={cx} cy={cy} r={rInnerHairline} fill="var(--bg-canvas)" stroke="var(--border-hairline)" strokeWidth="1" />

				{/* Zero-degree origin marker & progress frontier square node */}
				{(() => {
					const origin = polarToCartesian(cx, cy, rOuter, 0);
					const tip = polarToCartesian(cx, cy, (rInner + rOuter) / 2, activeDeg);
					return (
						<>
							<rect x={origin.x - 2.5} y={origin.y - 2.5} width="5" height="5" fill="var(--node-fill)" />
							{activeDeg > 2 && <rect x={tip.x - 3} y={tip.y - 3} width="6" height="6" fill="var(--accent)" />}
						</>
					);
				})()}

				{/* Perimeter square nodes */}
				{anchors.map((a) => {
					const pt = polarToCartesian(cx, cy, rCalibration, a.angleDeg);
					return (
						<rect
							key={a.angleDeg}
							x={pt.x - 3}
							y={pt.y - 3}
							width="6"
							height="6"
							fill={a.accent ? 'var(--accent)' : 'var(--node-fill)'}
						/>
					);
				})}
			</svg>

			{/* Crisp Editorial Center Readout */}
			<div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
				<span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
					{centerLabel}
				</span>
				<span className="mt-1 font-serif text-4xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
					{centerPrimary}
				</span>
				{centerSub && (
					<span className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-secondary)] tabular-nums">
						{centerSub}
					</span>
				)}
			</div>
		</div>
	);
}
