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

function describeAnnularSector(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number,
): string {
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

function starPath(cx: number, cy: number, outerR: number, innerR: number) {
  const pts: string[] = [];
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * 45 - 90) * (Math.PI / 180);
    pts.push(`${i === 0 ? 'M' : 'L'} ${(cx + r * Math.cos(angle)).toFixed(2)} ${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return `${pts.join(' ')} Z`;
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
  const cx = size / 2;
  const cy = size / 2;
  const rHalo = size * 0.48;
  const rCalibration = size * 0.455;
  const rOuter = size * 0.405;
  const rInner = size * 0.315;
  const rInnerOrnament = size * 0.285;
  const rCore = size * 0.26;

  const safeProgress = Math.max(0, Math.min(1, progress));
  const safeProjected =
    projectedProgress !== undefined
      ? Math.max(safeProgress, Math.min(1, projectedProgress))
      : safeProgress;

  const activeDeg = safeProgress * 360;
  const projectedDeg = safeProjected * 360;

  const ticks = Array.from({ length: 36 }, (_, idx) => {
    const angle = idx * 10;
    const isCardinal = idx % 9 === 0;
    const isMajor = idx % 3 === 0;
    const len = isCardinal ? 9 : isMajor ? 5.5 : 3;
    const pStart = polarToCartesian(cx, cy, rCalibration - len, angle);
    const pEnd = polarToCartesian(cx, cy, rCalibration, angle);
    return { pStart, pEnd, isCardinal, isMajor, angle };
  });

  const cardinals = [0, 90, 180, 270].map((deg) => polarToCartesian(cx, cy, rCalibration, deg));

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
        {/* Static outer flat dashed hairline */}
        <circle
          cx={cx}
          cy={cy}
          r={rHalo - 3}
          fill="none"
          stroke="var(--gold)"
          strokeWidth="1"
          strokeDasharray="16 10 3 10"
          strokeOpacity="0.45"
        />

        {/* Outer calibration ring */}
        <circle
          cx={cx}
          cy={cy}
          r={rCalibration}
          fill="none"
          stroke="var(--gold)"
          strokeWidth="1.2"
        />

        {/* Notch ticks */}
        {ticks.map((t) => (
          <line
            key={t.angle}
            x1={t.pStart.x}
            y1={t.pStart.y}
            x2={t.pEnd.x}
            y2={t.pEnd.y}
            stroke={t.isCardinal ? 'var(--border-strong)' : 'var(--gold)'}
            strokeOpacity={t.isCardinal ? 1 : t.isMajor ? 0.75 : 0.45}
            strokeWidth={t.isCardinal ? '1.4' : '1'}
          />
        ))}

        {/* Cardinal 4-point star markers */}
        {cardinals.map((pt, idx) => (
          <path
            key={idx}
            d={starPath(pt.x, pt.y, 5.2, 1.7)}
            fill="var(--gold)"
            stroke="var(--border-strong)"
            strokeWidth="0.7"
          />
        ))}

        {/* Base recessed track (flat solid) */}
        <path
          d={describeAnnularSector(cx, cy, rInner, rOuter, 0, 359.9)}
          fill="var(--bg-subtle)"
          stroke="var(--border-default)"
          strokeWidth="1"
        />

        {/* Projected gain arc (flat solid) */}
        {projectedDeg > activeDeg + 1 && (
          <path
            d={describeAnnularSector(cx, cy, rInner, rOuter, activeDeg, projectedDeg)}
            fill="var(--rarity-violet-bg)"
            stroke="var(--rarity-violet)"
            strokeWidth="1"
            strokeDasharray="3 2"
          />
        )}

        {/* Active progress arc (flat muted gold) */}
        {activeDeg > 0.5 && (
          <path
            d={describeAnnularSector(cx, cy, rInner, rOuter, 0, activeDeg)}
            fill="var(--gold)"
            stroke="var(--border-strong)"
            strokeWidth="1"
          />
        )}

        {/* Inner filigree hairline */}
        <circle
          cx={cx}
          cy={cy}
          r={rInnerOrnament}
          fill="none"
          stroke="var(--gold)"
          strokeWidth="1"
          strokeDasharray="2 3"
        />

        {/* Central flat ivory/midnight medallion */}
        <circle
          cx={cx}
          cy={cy}
          r={rCore}
          fill="var(--bg-surface)"
          stroke="var(--gold)"
          strokeWidth="1.5"
        />
        <circle
          cx={cx}
          cy={cy}
          r={rCore - 5}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth="0.8"
        />

        {/* Subtle geometric eight-point compass watermark inside dial center */}
        <path
          d={starPath(cx, cy, rCore - 12, (rCore - 12) * 0.24)}
          fill="var(--bg-subtle)"
          stroke="var(--gold)"
          strokeOpacity="0.35"
          strokeWidth="0.8"
        />

        {/* Origin star & progress frontier marker */}
        {(() => {
          const origin = polarToCartesian(cx, cy, rOuter, 0);
          const tip = polarToCartesian(cx, cy, (rInner + rOuter) / 2, activeDeg);
          return (
            <>
              <path
                d={starPath(origin.x, origin.y, 4.4, 1.5)}
                fill="var(--gold)"
                stroke="var(--border-strong)"
                strokeWidth="0.7"
              />
              {activeDeg > 2 && (
                <circle
                  cx={tip.x}
                  cy={tip.y}
                  r="4"
                  fill="var(--gold)"
                  stroke="var(--border-strong)"
                  strokeWidth="1.1"
                />
              )}
            </>
          );
        })()}

        {/* Optional perimeter anchor markers */}
        {anchors.map((a) => {
          const pt = polarToCartesian(cx, cy, rCalibration, a.angleDeg);
          return (
            <path
              key={a.angleDeg}
              d={starPath(pt.x, pt.y, 4.5, 1.5)}
              fill="var(--gold)"
              stroke="var(--border-strong)"
              strokeWidth="0.7"
            />
          );
        })}
      </svg>

      {/* Static Serif Center Readout */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
        <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
          {centerLabel}
        </span>
        <span className="mt-0.5 font-display text-4xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
          {centerPrimary}
        </span>
        {centerSub && (
          <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)] tabular-nums">
            {centerSub}
          </span>
        )}
      </div>
    </div>
  );
}
