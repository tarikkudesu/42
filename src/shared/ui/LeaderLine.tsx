import React from 'react';
import { DiamondBullet } from './Ornaments';

export function SquareNode({
  accent = false,
  size = 7,
  className = '',
}: {
  accent?: boolean;
  size?: number;
  className?: string;
}) {
  return <DiamondBullet accent={accent} size={size} className={className} />;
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

export function LeaderLine({
  x1,
  y1,
  x2,
  y2,
  elbowX,
  elbowY,
  accent = false,
  delayMs = 0,
  showEndNode = true,
}: LeaderLineProps) {
  void delayMs;
  const points =
    elbowX !== undefined && elbowY !== undefined
      ? `${x1},${y1} ${elbowX},${elbowY} ${x2},${y2}`
      : `${x1},${y1} ${x2},${y2}`;

  const strokeColor = accent ? 'var(--gold)' : 'var(--line-leader)';
  const nodeColor = 'var(--gold)';

  const diamondPath = (cx: number, cy: number, r: number) =>
    `M ${cx} ${cy - r} L ${cx + r} ${cy} L ${cx} ${cy + r} L ${cx - r} ${cy} Z`;

  return (
    <g>
      <polyline
        points={points}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.2"
      />
      {/* Origin diamond node on dial perimeter */}
      <path d={diamondPath(x1, y1, 4.2)} fill={nodeColor} stroke="var(--border-strong)" strokeWidth="0.9" />
      {/* Terminal diamond node adjacent to callout card */}
      {showEndNode && (
        <path d={diamondPath(x2, y2, 3.6)} fill={nodeColor} stroke="var(--border-strong)" strokeWidth="0.8" />
      )}
    </g>
  );
}
