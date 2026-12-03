import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ChessPuzzle, PuzzleStatus } from '../types';

interface PuzzlePathSelectorProps {
  puzzles: ChessPuzzle[];
  currentIndex: number;
  statuses: Record<string, PuzzleStatus>;
  onSelectIndex: (index: number) => void;
}

const NODES_PER_PATH = 12;
const VIEW_WIDTH = 920;
const VIEW_HEIGHT = 104;
const LEFT_PAD_X = 48;
const RIGHT_PAD_X = 48;
const HORIZON_Y = 90;

export function PuzzlePathSelector({
  puzzles,
  currentIndex,
  statuses,
  onSelectIndex,
}: PuzzlePathSelectorProps) {
  const totalPages = Math.max(1, Math.ceil(puzzles.length / NODES_PER_PATH));
  const [page, setPage] = useState<number>(() => Math.floor(currentIndex / NODES_PER_PATH));
  const wheelLockRef = useRef<number>(0);

  useEffect(() => {
    setPage(Math.floor(currentIndex / NODES_PER_PATH));
  }, [currentIndex]);

  const safePage = Math.min(Math.max(0, page), totalPages - 1);

  const visibleNodes = useMemo(() => {
    const start = safePage * NODES_PER_PATH;
    const slice = puzzles.slice(start, start + NODES_PER_PATH);
    const count = slice.length;
    const usableWidth = VIEW_WIDTH - LEFT_PAD_X - RIGHT_PAD_X;

    return slice.map((puzzle, localIdx) => {
      const globalIdx = start + localIdx;
      const t = count <= 1 ? 0.5 : localIdx / (count - 1);
      const x = count <= 1 ? VIEW_WIDTH / 2 : LEFT_PAD_X + t * usableWidth;

      // Sweeping dual-harmonic orbital wave across the horizontal horizon
      const phase = safePage * 0.9;
      const waveA = Math.sin(t * Math.PI * 1.75 + phase) * 18;
      const waveB = Math.cos(t * Math.PI * 3.4 - phase * 0.5) * 7;
      const y = Math.round(45 - waveA - waveB);

      return { puzzle, globalIdx, localIdx, t, x, y };
    });
  }, [puzzles, safePage]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (totalPages <= 1) return;
    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(dominant) < 18) return;
    const now = performance.now();
    if (now - wheelLockRef.current < 260) return;
    wheelLockRef.current = now;

    if (dominant > 0 && safePage < totalPages - 1) {
      setPage((p) => Math.min(totalPages - 1, p + 1));
    } else if (dominant < 0 && safePage > 0) {
      setPage((p) => Math.max(0, p - 1));
    }
  };

  // Generate horizon caliper ticks across the baseline
  const horizonTicks = useMemo(() => {
    const ticks: { x: number; major: boolean }[] = [];
    const totalTicks = 44;
    const usable = VIEW_WIDTH - 48;
    for (let i = 0; i <= totalTicks; i++) {
      ticks.push({
        x: 24 + (i / totalTicks) * usable,
        major: i % 4 === 0,
      });
    }
    return ticks;
  }, []);

  const rangeStart = safePage * NODES_PER_PATH + 1;
  const rangeEnd = Math.min((safePage + 1) * NODES_PER_PATH, puzzles.length);

  // Build up to 8 visible range segment tabs when decks are very large
  const pageSegments = useMemo(() => {
    if (totalPages <= 1) return [];
    const maxSegments = 8;
    if (totalPages <= maxSegments) {
      return Array.from({ length: totalPages }, (_, idx) => ({
        pageIdx: idx,
        label: `${idx * NODES_PER_PATH + 1}–${Math.min((idx + 1) * NODES_PER_PATH, puzzles.length)}`,
      }));
    }
    const half = Math.floor(maxSegments / 2);
    let start = Math.max(0, safePage - half);
    const end = Math.min(totalPages, start + maxSegments);
    start = Math.max(0, end - maxSegments);
    return Array.from({ length: end - start }, (_, offset) => {
      const idx = start + offset;
      return {
        pageIdx: idx,
        label: `${idx * NODES_PER_PATH + 1}–${Math.min((idx + 1) * NODES_PER_PATH, puzzles.length)}`,
      };
    });
  }, [puzzles.length, safePage, totalPages]);

  return (
    <div
      onWheel={handleWheel}
      className="w-full max-w-[min(100%,940px)] select-none"
      aria-label="Puzzle timeline selector"
    >
      {/* Horizontal Timeline Stage Directly on Monobackground */}
      <div className="relative flex items-center gap-1 sm:gap-2">
        {/* Left Entry Vector Arrow */}
        {totalPages > 1 && (
          <button
            type="button"
            disabled={safePage <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            aria-label="Previous puzzles"
            className="flex h-10 w-8 shrink-0 cursor-pointer items-center justify-center text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)] disabled:cursor-default disabled:opacity-25"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        {/* Sweeping Horizontal Celestial SVG Track + Interactive Waypoint Numbers */}
        <div
          className="relative min-w-0 flex-1"
          style={{ aspectRatio: `${VIEW_WIDTH} / ${VIEW_HEIGHT}` }}
        >
          <svg
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          >
            {/* Horizon Baseline & Architectural Caliper Ticks */}
            <line
              x1="20"
              y1={HORIZON_Y}
              x2={VIEW_WIDTH - 20}
              y2={HORIZON_Y}
              stroke="var(--border-hairline)"
              strokeWidth="0.9"
              strokeOpacity="0.55"
            />
            {horizonTicks.map((tick, idx) => (
              <line
                key={`htick-${idx}`}
                x1={tick.x}
                y1={tick.major ? HORIZON_Y - 4 : HORIZON_Y - 2}
                x2={tick.x}
                y2={tick.major ? HORIZON_Y + 4 : HORIZON_Y + 2}
                stroke="var(--line-leader)"
                strokeWidth={tick.major ? '1' : '0.75'}
                strokeOpacity={tick.major ? 0.6 : 0.32}
              />
            ))}

            {/* Subtle Orbital Chord Echo Arcs Across Wave Crests */}
            {visibleNodes.length >= 4 && (
              <>
                <path
                  d={`M ${visibleNodes[0].x} ${visibleNodes[0].y} Q ${
                    (visibleNodes[0].x + visibleNodes[Math.min(3, visibleNodes.length - 1)].x) / 2
                  } 4 ${visibleNodes[Math.min(3, visibleNodes.length - 1)].x} ${
                    visibleNodes[Math.min(3, visibleNodes.length - 1)].y
                  }`}
                  fill="none"
                  stroke="var(--gold)"
                  strokeWidth="0.75"
                  strokeDasharray="2 6"
                  strokeOpacity="0.35"
                />
                {visibleNodes.length >= 9 && (
                  <path
                    d={`M ${visibleNodes[4].x} ${visibleNodes[4].y} Q ${
                      (visibleNodes[4].x + visibleNodes[8].x) / 2
                    } 6 ${visibleNodes[8].x} ${visibleNodes[8].y}`}
                    fill="none"
                    stroke="var(--gold)"
                    strokeWidth="0.75"
                    strokeDasharray="2 6"
                    strokeOpacity="0.35"
                  />
                )}
              </>
            )}

            {/* Vertical Drop-Plumb Lines from Milestone & Active Nodes to Horizon */}
            {visibleNodes.map((node) => {
              const isMilestone = (node.globalIdx + 1) % 5 === 0 || node.globalIdx === currentIndex;
              if (!isMilestone) return null;
              const isCurrent = node.globalIdx === currentIndex;
              return (
                <g key={`plumb-${node.globalIdx}`}>
                  <line
                    x1={node.x}
                    y1={node.y + 18}
                    x2={node.x}
                    y2={HORIZON_Y}
                    stroke={isCurrent ? 'var(--accent)' : 'var(--line-leader)'}
                    strokeWidth={isCurrent ? '1.1' : '0.8'}
                    strokeDasharray={isCurrent ? undefined : '2 3'}
                    strokeOpacity={isCurrent ? 0.75 : 0.45}
                  />
                  <circle
                    cx={node.x}
                    cy={HORIZON_Y}
                    r={isCurrent ? 2.6 : 1.8}
                    fill={isCurrent ? 'var(--accent)' : 'var(--gold)'}
                    fillOpacity={isCurrent ? 0.95 : 0.65}
                  />
                </g>
              );
            })}

            {/* Subtle Celestial 4-Point Spark Marks Opposite Wave Valleys */}
            {visibleNodes.map((node, i) => {
              if (i % 3 !== 1) return null;
              const starY = node.y > 54 ? node.y - 34 : node.y + 30;
              return (
                <path
                  key={`star-${node.globalIdx}`}
                  d={`M ${node.x} ${starY - 4} L ${node.x + 1.1} ${starY - 1.1} L ${node.x + 4} ${starY} L ${node.x + 1.1} ${starY + 1.1} L ${node.x} ${starY + 4} L ${node.x - 1.1} ${starY + 1.1} L ${node.x - 4} ${starY} L ${node.x - 1.1} ${starY - 1.1} Z`}
                  fill="var(--gold)"
                  fillOpacity="0.45"
                />
              );
            })}

            {/* Flowing Horizontal Cubic Bezier Splines Between Consecutive Numbers */}
            {visibleNodes.map((node, i) => {
              if (i >= visibleNodes.length - 1) return null;
              const next = visibleNodes[i + 1];
              const midX = (node.x + next.x) / 2;
              const midY = (node.y + next.y) / 2;
              const d = `M ${node.x.toFixed(1)} ${node.y.toFixed(1)} C ${midX.toFixed(1)} ${node.y.toFixed(1)}, ${midX.toFixed(1)} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
              const isClearedLink = statuses[node.puzzle.id] === 'solved';
              const leadsToCurrent = next.globalIdx === currentIndex;

              return (
                <g key={`link-${node.globalIdx}`}>
                  {isClearedLink && (
                    <path
                      d={d}
                      fill="none"
                      stroke="var(--gold)"
                      strokeWidth="4"
                      strokeOpacity="0.16"
                    />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={
                      leadsToCurrent
                        ? 'var(--accent)'
                        : isClearedLink
                          ? 'var(--gold)'
                          : 'var(--line-leader)'
                    }
                    strokeWidth={leadsToCurrent || isClearedLink ? '1.9' : '1.2'}
                    strokeDasharray={isClearedLink || leadsToCurrent ? undefined : '4 5'}
                    strokeOpacity={isClearedLink || leadsToCurrent ? 0.92 : 0.52}
                  />
                  {/* Midpoint directional chevron/diamond */}
                  <path
                    d={`M ${midX - 2.2} ${midY - 2.6} L ${midX + 2.4} ${midY} L ${midX - 2.2} ${midY + 2.6}`}
                    fill="none"
                    stroke={
                      leadsToCurrent
                        ? 'var(--accent)'
                        : isClearedLink
                          ? 'var(--border-strong)'
                          : 'var(--line-leader)'
                    }
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity={isClearedLink || leadsToCurrent ? 0.9 : 0.55}
                  />
                </g>
              );
            })}
          </svg>

          {/* Interactive Numbered Timeline Nodes */}
          {visibleNodes.map((node) => {
            const status = statuses[node.puzzle.id] ?? 'unsolved';
            const isCurrent = node.globalIdx === currentIndex;
            const isSolved = status === 'solved';
            const isFailed = status === 'failed';
            const isMilestone = (node.globalIdx + 1) % 5 === 0;

            const leftPct = (node.x / VIEW_WIDTH) * 100;
            const topPct = (node.y / VIEW_HEIGHT) * 100;
            const statusLabel = isSolved ? 'Solved' : isFailed ? 'Missed' : 'Unsolved';

            return (
              <button
                key={`${node.puzzle.id}-${node.globalIdx}`}
                type="button"
                onClick={() => onSelectIndex(node.globalIdx)}
                aria-current={isCurrent ? 'true' : undefined}
                aria-label={`Puzzle ${node.globalIdx + 1}, ${statusLabel}`}
                style={{
                  left: `${leftPct.toFixed(2)}%`,
                  top: `${topPct.toFixed(2)}%`,
                }}
                className="group absolute flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-outline)]"
              >
                {/* Current Node Astrolabe Orbit & Compass Crosshairs */}
                {isCurrent && (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[-4px] rounded-full border border-dashed border-[var(--accent)]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-2 h-1.5 w-[1.5px] bg-[var(--accent)]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-2 h-1.5 w-[1.5px] bg-[var(--accent)]"
                    />
                  </>
                )}

                {/* Solved Node Rotated Diamond Crest Halo (subtle, no boxes!) */}
                {!isCurrent && isSolved && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute h-8 w-8 rotate-45 rounded-[3px] border border-[var(--gold)] bg-[var(--bg-canvas)] transition-transform duration-150 group-hover:scale-110 motion-reduce:transition-none"
                  />
                )}

                {/* Core Number Circle / Medallion */}
                <span
                  className={`relative z-[1] flex items-center justify-center rounded-full font-mono text-xs tabular-nums transition-transform duration-150 motion-reduce:transition-none ${
                    isCurrent
                      ? 'h-9 w-9 scale-105 border border-[var(--border-strong)] bg-[var(--gold)] font-bold text-[var(--rarity-gold-text)]'
                      : isSolved
                        ? 'h-7 w-7 font-semibold text-[var(--accent)] group-hover:scale-110'
                        : isFailed
                          ? 'h-8 w-8 border border-[var(--status-danger)] bg-[var(--bg-canvas)] font-medium text-[var(--status-danger)] group-hover:scale-110'
                          : isMilestone
                            ? 'h-8 w-8 border border-[var(--line-leader)] bg-[var(--bg-canvas)] font-semibold text-[var(--text-primary)] group-hover:scale-110 group-hover:border-[var(--accent)]'
                            : 'h-7 w-7 border border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] group-hover:scale-110 group-hover:border-[var(--accent)] group-hover:text-[var(--text-primary)]'
                  }`}
                >
                  {node.globalIdx + 1}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Exit Vector Arrow */}
        {totalPages > 1 && (
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            aria-label="Next puzzles"
            className="flex h-10 w-8 shrink-0 cursor-pointer items-center justify-center text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)] disabled:cursor-default disabled:opacity-25"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Minimal Horizon Range Scrubber (Only when >12 puzzles) */}
      {totalPages > 1 && (
        <div className="mt-0.5 flex flex-wrap items-center justify-center gap-4 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            {pageSegments.map((seg) => {
              const active = seg.pageIdx === safePage;
              return (
                <button
                  key={seg.pageIdx}
                  type="button"
                  onClick={() => setPage(seg.pageIdx)}
                  className={`cursor-pointer border-b pb-0.5 transition-colors ${
                    active
                      ? 'border-[var(--accent)] font-semibold text-[var(--text-primary)]'
                      : 'border-transparent hover:text-[var(--text-primary)]'
                  }`}
                >
                  {seg.label}
                </button>
              );
            })}
          </div>
          {totalPages > 8 && (
            <span>
              {rangeStart}–{rangeEnd} / {puzzles.length}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
