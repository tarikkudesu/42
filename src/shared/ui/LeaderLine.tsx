import React from 'react';

export function SquareNode({ accent = false, size = 6, className = '' }: { accent?: boolean; size?: number; className?: string }) {
	return (
		<span
			aria-hidden="true"
			style={{ width: size, height: size }}
			className={`inline-block shrink-0 ${accent ? 'bg-[var(--accent)]' : 'bg-[var(--node-fill)]'} ${className}`}
		/>
	);
}

interface LeaderLineProps {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	elbowX?: number;
	elbowY?: number;
	accent?: boolean;
	delayMs?: number;
	showEndNode?: boolean;
}

export function LeaderLine({ x1, y1, x2, y2, elbowX, elbowY, accent = false, delayMs = 0, showEndNode = true }: LeaderLineProps) {
	const points = elbowX !== undefined && elbowY !== undefined ? `${x1},${y1} ${elbowX},${elbowY} ${x2},${y2}` : `${x1},${y1} ${x2},${y2}`;

	const dx1 = (elbowX ?? x2) - x1;
	const dy1 = (elbowY ?? y2) - y1;
	const len1 = Math.hypot(dx1, dy1);
	const len2 = elbowX !== undefined && elbowY !== undefined ? Math.hypot(x2 - elbowX, y2 - elbowY) : 0;
	const totalLen = Math.ceil(len1 + len2) + 8;

	const strokeColor = accent ? 'var(--accent)' : 'var(--line-leader)';
	const nodeColor = accent ? 'var(--accent)' : 'var(--node-fill)';

	return (
		<g>
			<polyline
				points={points}
				fill="none"
				stroke={strokeColor}
				strokeWidth="1"
				className="animate-leader-draw"
				style={
					{
						'--dash-len': totalLen,
						animationDelay: `${delayMs}ms`,
					} as React.CSSProperties
				}
			/>
			{/* Origin square node on ring perimeter */}
			<rect x={x1 - 3} y={y1 - 3} width="6" height="6" fill={nodeColor} />
			{/* Terminal square node adjacent to callout */}
			{showEndNode && <rect x={x2 - 2.5} y={y2 - 2.5} width="5" height="5" fill={nodeColor} />}
		</g>
	);
}
