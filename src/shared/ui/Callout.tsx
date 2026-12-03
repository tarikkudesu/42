import React from 'react';
import { LabelChip } from './LabelChip';
import {
  CornerOrnaments,
  DiamondBullet,
  ElementEmblem,
  type ElementEmblemKind,
} from './Ornaments';

interface CalloutProps {
  label: string;
  headline: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  onNavigate?: () => void;
  active?: boolean;
  rarity?: 'default' | 'gold' | 'violet';
  element?: ElementEmblemKind;
  align?: 'left' | 'right';
  children?: React.ReactNode;
  className?: string;
}

export function Callout({
  label,
  headline,
  description,
  meta,
  onNavigate,
  active = false,
  rarity = 'default',
  element,
  align = 'left',
  children,
  className = '',
}: CalloutProps) {
  const isRight = align === 'right';
  const chipTone =
    rarity === 'gold'
      ? 'accent'
      : rarity === 'violet'
        ? 'violet'
        : active
          ? 'accent'
          : 'default';

  const frameBorder =
    rarity === 'violet'
      ? 'border-[var(--rarity-violet-border)]'
      : 'border-[var(--border-default)]';

  return (
    <article
      className={`ornate-panel flex flex-col px-4 py-3.5 ${frameBorder} ${
        isRight ? 'min-[1140px]:items-end min-[1140px]:text-right' : 'items-start text-left'
      } ${className}`}
    >
      <CornerOrnaments />

      {/* Header row with element emblem + flat pill + gold underline */}
      <div
        className={`flex w-full items-center justify-between gap-2 border-b border-[var(--gold)] pb-2 ${
          isRight ? 'min-[1140px]:flex-row-reverse' : ''
        }`}
      >
        <div className={`flex items-center gap-2 ${isRight ? 'min-[1140px]:flex-row-reverse' : ''}`}>
          {element ? (
            <ElementEmblem kind={element} size={18} />
          ) : (
            <DiamondBullet accent={active || rarity === 'gold'} size={7} />
          )}
          <LabelChip onClick={onNavigate} tone={chipTone}>
            {label}
          </LabelChip>
        </div>
      </div>

      <div className="mt-2.5 font-display text-lg font-semibold leading-snug text-[var(--text-primary)] tabular-nums">
        {headline}
      </div>

      {description && (
        <p className="mt-1 max-w-[34ch] text-xs leading-relaxed text-[var(--text-secondary)]">
          {description}
        </p>
      )}

      {meta && (
        <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.07em] text-[var(--text-muted)] tabular-nums">
          {meta}
        </div>
      )}

      {children && <div className="mt-2.5 w-full max-w-[260px]">{children}</div>}
    </article>
  );
}
