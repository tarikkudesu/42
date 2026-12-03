import { useId } from 'react';

export function HatchPatternDefs({
  prefix,
  pitch = 5,
}: {
  prefix: string;
  pitch?: number;
}) {
  return (
    <defs>
      <pattern
        id={`${prefix}-ink`}
        width={pitch}
        height={pitch}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-45)"
      >
        <line
          x1="0"
          y1="0"
          x2="0"
          y2={pitch}
          stroke="var(--hatch-ink)"
          strokeWidth="1"
        />
      </pattern>
      <pattern
        id={`${prefix}-muted`}
        width={pitch}
        height={pitch}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-45)"
      >
        <line
          x1="0"
          y1="0"
          x2="0"
          y2={pitch}
          stroke="var(--hatch-muted)"
          strokeWidth="1"
        />
      </pattern>
      <pattern
        id={`${prefix}-accent`}
        width={pitch}
        height={pitch}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-45)"
      >
        <line
          x1="0"
          y1="0"
          x2="0"
          y2={pitch}
          stroke="var(--hatch-accent)"
          strokeWidth="1.25"
        />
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
  height = 10,
  tone = 'ink',
  label,
  valueLabel,
  className = '',
}: HatchFillProps) {
  const uid = useId().replace(/:/g, '');
  const safeMax = max > 0 ? max : 100;
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
  const projPct =
    projectedValue !== undefined
      ? Math.max(pct, Math.min(100, (projectedValue / safeMax) * 100))
      : pct;

  return (
    <div className={`w-full ${className}`}>
      {(label || valueLabel) && (
        <div className="mb-1.5 flex items-baseline justify-between gap-2 font-sans text-[11px]">
          {label && (
            <span className="font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)]">
              {label}
            </span>
          )}
          {valueLabel && (
            <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
              {valueLabel}
            </span>
          )}
        </div>
      )}
      <div
        className="relative w-full overflow-hidden rounded-full border border-[var(--border-default)] bg-[var(--bg-subtle)] p-[2px]"
        style={{ height: height + 4 }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-full">
          {projPct > pct && (
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[var(--rarity-violet)]"
              style={{ width: `${projPct}%`, opacity: 0.45 }}
            />
          )}
          {pct > 0 && (
            <div
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${pct}%`,
                backgroundColor: tone === 'accent' ? 'var(--rarity-violet)' : 'var(--gold)',
              }}
            />
          )}
        </div>
        <span aria-hidden="true" data-hatch-uid={uid} className="sr-only" />
      </div>
    </div>
  );
}
