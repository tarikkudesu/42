import { Volume2, VolumeX } from 'lucide-react';
import { chessAudio } from '../services/chessAudio';
import {
  BOARD_SIZE_OPTIONS,
  BOARD_THEMES,
  PIECE_SET_OPTIONS,
  SOUND_PACK_OPTIONS,
} from '../services/puzzleStorage';
import type {
  BoardFrameStyle,
  BoardSizeId,
  BoardThemeId,
  ChessBoardPreferences,
  CoordinatePosition,
  PieceSetId,
  SoundPackId,
} from '../types';
import { ChessPieceSvg } from './ChessPieceSvg';

interface BoardCustomizationPanelProps {
  prefs: ChessBoardPreferences;
  onUpdatePrefs: (patch: Partial<ChessBoardPreferences>) => void;
}

const BOARD_THEME_LIST = Object.values(BOARD_THEMES);

const COORD_OPTIONS: { id: CoordinatePosition; label: string }[] = [
  { id: 'inside', label: 'Inside' },
  { id: 'rim', label: 'Outer Rim' },
  { id: 'hidden', label: 'Hidden' },
];

const FRAME_OPTIONS: { id: BoardFrameStyle; label: string }[] = [
  { id: 'framed', label: 'Framed' },
  { id: 'hairline', label: 'Minimal Edge' },
];

export function BoardCustomizationPanel({
  prefs,
  onUpdatePrefs,
}: BoardCustomizationPanelProps) {
  return (
    <section
      aria-label="Board, piece, and audio customization"
      className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4"
    >
      {/* Row 1: Board Themes */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-20 shrink-0 text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Board
        </span>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Board theme">
          {BOARD_THEME_LIST.map((themeItem) => {
            const active = prefs.boardTheme === themeItem.id;
            return (
              <button
                key={themeItem.id}
                type="button"
                onClick={() => onUpdatePrefs({ boardTheme: themeItem.id as BoardThemeId })}
                aria-pressed={active}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="grid h-4 w-4 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-[2px] border border-[var(--border-strong)]"
                >
                  <span className={themeItem.swatchLight} />
                  <span className={themeItem.swatchDark} />
                  <span className={themeItem.swatchDark} />
                  <span className={themeItem.swatchLight} />
                </span>
                <span>{themeItem.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Piece Sets & Board Size */}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-[var(--border-hairline)] pt-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="w-20 shrink-0 text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Pieces
          </span>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Piece style">
            {PIECE_SET_OPTIONS.map((opt) => {
              const active = prefs.pieceSet === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ pieceSet: opt.id as PieceSetId })}
                  aria-pressed={active}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <ChessPieceSvg type="n" color="w" pieceSet={opt.id} className="h-4 w-4 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Board Size
          </span>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Board size">
            {BOARD_SIZE_OPTIONS.map((sz) => {
              const active = prefs.boardSize === sz.id;
              return (
                <button
                  key={sz.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ boardSize: sz.id as BoardSizeId })}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {sz.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Coordinates, Frame & Markers */}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-[var(--border-hairline)] pt-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="w-20 shrink-0 text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Layout
          </span>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Coordinate style">
            {COORD_OPTIONS.map((c) => {
              const active = prefs.coordPosition === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onUpdatePrefs({
                      coordPosition: c.id,
                      showCoordinates: c.id !== 'hidden',
                    })
                  }
                  aria-pressed={active}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  Coords: {c.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Frame style">
            {FRAME_OPTIONS.map((f) => {
              const active = prefs.frameStyle === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ frameStyle: f.id })}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={prefs.showLegalMoves}
            onClick={() => onUpdatePrefs({ showLegalMoves: !prefs.showLegalMoves })}
            className={`cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
              prefs.showLegalMoves
                ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            Legal Dots: {prefs.showLegalMoves ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            aria-pressed={prefs.showLastMove}
            onClick={() => onUpdatePrefs({ showLastMove: !prefs.showLastMove })}
            className={`cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
              prefs.showLastMove
                ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            Last Move: {prefs.showLastMove ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Row 4: Sound Effects */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-t border-[var(--border-hairline)] pt-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="w-20 shrink-0 text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Audio
          </span>
          <button
            type="button"
            aria-pressed={prefs.soundEnabled}
            onClick={() => {
              const next = !prefs.soundEnabled;
              onUpdatePrefs({ soundEnabled: next });
              if (next) {
                chessAudio.play('move', {
                  enabled: true,
                  volume: prefs.soundVolume,
                  pack: prefs.soundPack,
                });
              }
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
              prefs.soundEnabled
                ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {prefs.soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span>Sound: {prefs.soundEnabled ? 'On' : 'Muted'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sound pack">
            {SOUND_PACK_OPTIONS.map((sp) => {
              const active = prefs.soundPack === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    onUpdatePrefs({ soundPack: sp.id as SoundPackId });
                    chessAudio.play('capture', {
                      enabled: true,
                      volume: prefs.soundVolume,
                      pack: sp.id as SoundPackId,
                    });
                  }}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
          <span>Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(prefs.soundVolume * 100)}
            onChange={(e) =>
              onUpdatePrefs({ soundVolume: Math.max(0, Math.min(1, Number(e.target.value) / 100)) })
            }
            aria-label="Sound volume"
            className="h-1.5 w-24 cursor-pointer accent-[var(--accent)]"
          />
          <span className="w-8 text-right font-mono tabular-nums">
            {Math.round(prefs.soundVolume * 100)}%
          </span>
        </label>
      </div>
    </section>
  );
}
