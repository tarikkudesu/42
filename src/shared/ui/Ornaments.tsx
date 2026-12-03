import React from 'react';

export function FourPointStar({
  size = 10,
  className = '',
  tone = 'gold',
}: {
  size?: number;
  className?: string;
  tone?: 'gold' | 'violet' | 'ink';
}) {
  const color =
    tone === 'violet'
      ? 'var(--rarity-violet)'
      : tone === 'ink'
        ? 'currentColor'
        : 'var(--gold)';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M12 1.5L14.6 9.4L22.5 12L14.6 14.6L12 22.5L9.4 14.6L1.5 12L9.4 9.4L12 1.5Z"
        fill={color}
      />
    </svg>
  );
}

export function DiamondBullet({
  size = 7,
  accent = false,
  className = '',
}: {
  size?: number;
  accent?: boolean;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <path
        d="M6 0.8L11.2 6L6 11.2L0.8 6Z"
        fill={accent ? 'var(--gold)' : 'var(--node-fill)'}
        stroke="var(--border-strong)"
        strokeWidth="0.8"
      />
    </svg>
  );
}

export function CornerOrnaments({ className = '' }: { className?: string }) {
  const cornerCls = 'pointer-events-none absolute text-[var(--gold)]';

  return (
    <div aria-hidden="true" className={className}>
      <FourPointStar size={8} className={`${cornerCls} top-1.5 left-1.5`} />
      <FourPointStar size={8} className={`${cornerCls} top-1.5 right-1.5`} />
      <FourPointStar size={8} className={`${cornerCls} bottom-1.5 left-1.5`} />
      <FourPointStar size={8} className={`${cornerCls} bottom-1.5 right-1.5`} />
    </div>
  );
}

export function GoldDivider({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`flex items-center gap-2 ${className}`}>
      <span className="h-px flex-1 bg-[var(--gold)]" />
      <FourPointStar size={9} />
      <span className="h-px flex-1 bg-[var(--gold)]" />
    </div>
  );
}

export type ElementEmblemKind = 'xp' | 'salah' | 'leaderboard' | 'cleaner';

export function ElementEmblem({
  kind,
  size = 18,
  className = '',
}: {
  kind: ElementEmblemKind;
  size?: number;
  className?: string;
}) {
  if (kind === 'xp') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <circle cx="12" cy="12" r="9.2" stroke="var(--accent)" strokeWidth="1.3" />
        <path
          d="M12 3.8L14.2 9.8L20.2 12L14.2 14.2L12 20.2L9.8 14.2L3.8 12L9.8 9.8L12 3.8Z"
          fill="var(--accent-subtle)"
          stroke="var(--accent)"
          strokeWidth="1.2"
        />
        <circle cx="12" cy="12" r="1.8" fill="var(--gold)" />
      </svg>
    );
  }

  if (kind === 'salah') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <circle cx="12" cy="12" r="9.2" stroke="var(--accent)" strokeWidth="1.3" strokeDasharray="2 2" />
        <path
          d="M14.8 6.4A6.2 6.2 0 1 0 17.6 15.8A4.9 4.9 0 1 1 14.8 6.4Z"
          fill="var(--accent-subtle)"
          stroke="var(--accent)"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M16.5 6.8L17.2 8.6L19 9.3L17.2 10L16.5 11.8L15.8 10L14 9.3L15.8 8.6Z" fill="var(--gold)" />
      </svg>
    );
  }

  if (kind === 'leaderboard') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
        <path
          d="M4.5 16.5L6.2 8.5L12 12.2L17.8 8.5L19.5 16.5H4.5Z"
          fill="var(--accent-subtle)"
          stroke="var(--accent)"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M12 4L13.1 6.6L15.7 7.7L13.1 8.8L12 11.4L10.9 8.8L8.3 7.7L10.9 6.6Z" fill="var(--gold)" />
        <line x1="5.5" y1="19" x2="18.5" y2="19" stroke="var(--accent)" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path
        d="M12 3L18.5 12L12 21L5.5 12L12 3Z"
        fill="var(--rarity-violet-bg)"
        stroke="var(--rarity-violet)"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M12 6.8L14.8 12L12 17.2L9.2 12L12 6.8Z" stroke="var(--gold)" strokeWidth="1.1" />
    </svg>
  );
}
