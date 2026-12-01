import { useEffect, useMemo, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { BOARD_THEMES } from '../services/puzzleStorage';
import type { BoardThemeId, PieceSetId } from '../types';
import { ChessPieceSvg } from './ChessPieceSvg';

interface ChessboardProps {
  fen: string;
  orientation: Color;
  interactive: boolean;
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  lastMove?: { from: Square; to: Square } | null;
  hintSquares?: { from?: Square; to?: Square } | null;
  wrongSquare?: Square | null;
  onMoveAttempt: (from: Square, to: Square, promotion?: PieceSymbol) => void;
}

const FILES_ASC = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const FILES_DESC = ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] as const;
const RANKS_DESC = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const RANKS_ASC = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
const PROMOTION_PIECES: PieceSymbol[] = ['q', 'r', 'b', 'n'];

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export function Chessboard({
  fen,
  orientation,
  interactive,
  boardTheme,
  pieceSet,
  showCoordinates,
  showLegalMoves,
  lastMove,
  hintSquares,
  wrongSquare,
  onMoveAttempt,
}: ChessboardProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const [dragOverSquare, setDragOverSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);

  useEffect(() => {
    setSelectedSquare(null);
    setDragFrom(null);
    setDragOverSquare(null);
    setPendingPromotion(null);
  }, [fen]);

  useEffect(() => {
    if (!pendingPromotion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingPromotion(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingPromotion]);

  const theme = BOARD_THEMES[boardTheme] ?? BOARD_THEMES.parchment;
  const chess = useMemo(() => new Chess(fen), [fen]);
  const turn = chess.turn();
  const inCheck = chess.isCheck();

  const checkKingSquare = useMemo<Square | null>(() => {
    if (!inCheck) return null;
    const found = chess.findPiece({ type: 'k', color: turn });
    return found[0] ?? null;
  }, [chess, inCheck, turn]);

  const legalMovesFromSelected = useMemo<Move[]>(() => {
    const activeOrigin = selectedSquare ?? dragFrom;
    if (!interactive || !activeOrigin) return [];
    try {
      return chess.moves({ square: activeOrigin, verbose: true });
    } catch {
      return [];
    }
  }, [chess, dragFrom, interactive, selectedSquare]);

  const legalTargetMap = useMemo(() => {
    const map = new Map<Square, Move[]>();
    for (const move of legalMovesFromSelected) {
      const list = map.get(move.to) ?? [];
      list.push(move);
      map.set(move.to, list);
    }
    return map;
  }, [legalMovesFromSelected]);

  const files = orientation === 'w' ? FILES_ASC : FILES_DESC;
  const ranks = orientation === 'w' ? RANKS_DESC : RANKS_ASC;

  const attemptMoveBetween = (from: Square, to: Square) => {
    if (!interactive) return;
    let candidateMoves: Move[] = [];
    try {
      candidateMoves = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    } catch {
      candidateMoves = [];
    }
    if (candidateMoves.length === 0) return;

    const needsPromotion = candidateMoves.some((m) => m.isPromotion());
    setSelectedSquare(null);
    setDragFrom(null);
    setDragOverSquare(null);

    if (needsPromotion) {
      setPendingPromotion({ from, to, color: turn });
      return;
    }

    onMoveAttempt(from, to);
  };

  const handleSquareClick = (square: Square) => {
    if (!interactive || pendingPromotion) return;

    const piece = chess.get(square);

    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargetMap.has(square)) {
        attemptMoveBetween(selectedSquare, square);
        return;
      }
    }

    if (piece && piece.color === turn) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>, square: Square) => {
    const piece = chess.get(square);
    if (!interactive || pendingPromotion || !piece || piece.color !== turn) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', square);
    e.dataTransfer.effectAllowed = 'move';
    setDragFrom(square);
    setSelectedSquare(square);
  };

  const handleDragEnd = () => {
    setDragFrom(null);
    setDragOverSquare(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLButtonElement>, targetSquare: Square) => {
    e.preventDefault();
    const origin = (e.dataTransfer.getData('text/plain') as Square) || dragFrom;
    setDragOverSquare(null);
    setDragFrom(null);
    if (!origin || origin === targetSquare) return;
    attemptMoveBetween(origin, targetSquare);
  };

  return (
    <div className="relative w-full max-w-[500px] select-none">
      <div
        role="grid"
        aria-label="Chessboard"
        className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-default)]"
      >
        {ranks.map((rank, rIdx) =>
          files.map((file, fIdx) => {
            const square = `${file}${rank}` as Square;
            const piece = chess.get(square);
            const isDark = (FILES_ASC.indexOf(file) + Number(rank)) % 2 === 1;
            const isSelected = selectedSquare === square;
            const isLastFrom = lastMove?.from === square;
            const isLastTo = lastMove?.to === square;
            const isHintFrom = hintSquares?.from === square;
            const isHintTo = hintSquares?.to === square;
            const isWrong = wrongSquare === square;
            const isCheck = checkKingSquare === square;
            const isDragOver = dragOverSquare === square && legalTargetMap.has(square);
            const isLegalTarget = legalTargetMap.has(square);
            const canDrag = Boolean(interactive && !pendingPromotion && piece && piece.color === turn);

            let squareBgClass = isDark ? theme.darkSquare : theme.lightSquare;

            if (isSelected) {
              squareBgClass = theme.selectedSquare;
            } else if (isLastFrom || isLastTo) {
              squareBgClass = isDark ? theme.lastDarkSquare : theme.lastLightSquare;
            }

            if (isWrong) {
              squareBgClass = 'bg-[#e8b4b4] dark:bg-[#6e333c]';
            }

            const coordColorClass = isDark ? theme.coordOnDark : theme.coordOnLight;

            const pieceLabel = piece
              ? `, ${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type]}`
              : '';
            const legalLabel = isLegalTarget ? ', legal move' : '';

            return (
              <button
                key={square}
                type="button"
                role="gridcell"
                aria-label={`${square}${pieceLabel}${legalLabel}`}
                draggable={canDrag}
                onDragStart={(e) => handleDragStart(e, square)}
                onDragEnd={handleDragEnd}
                onDragOver={(e) => {
                  if (interactive && legalTargetMap.has(square)) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverSquare !== square) setDragOverSquare(square);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverSquare === square) setDragOverSquare(null);
                }}
                onDrop={(e) => handleDrop(e, square)}
                onClick={() => handleSquareClick(square)}
                className={`relative flex aspect-square w-full items-center justify-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-outline)] ${squareBgClass} ${
                  canDrag || isLegalTarget ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {/* Rank coordinate on left edge */}
                {showCoordinates && fIdx === 0 && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0.5 left-1 font-mono text-[10px] font-semibold leading-none tabular-nums ${coordColorClass}`}
                  >
                    {rank}
                  </span>
                )}

                {/* File coordinate on bottom edge */}
                {showCoordinates && rIdx === 7 && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute right-1 bottom-0.5 font-mono text-[10px] font-semibold leading-none ${coordColorClass}`}
                  >
                    {file}
                  </span>
                )}

                {/* King in check indicator */}
                {isCheck && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0.5 rounded-[4px] border-2 border-[var(--status-danger)]"
                  />
                )}

                {/* Hint square border */}
                {(isHintFrom || isHintTo) && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0.5 rounded-[4px] border-2 ${
                      isHintTo ? 'border-[var(--status-success)]' : 'border-[var(--accent)]'
                    }`}
                  />
                )}

                {/* Drag hover ring */}
                {isDragOver && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 border-2 border-[var(--text-primary)]"
                  />
                )}

                {/* Piece graphic */}
                {piece && (
                  <ChessPieceSvg
                    type={piece.type}
                    color={piece.color}
                    pieceSet={pieceSet}
                    className="pointer-events-none relative z-[1] h-[82%] w-[82%]"
                  />
                )}

                {/* Legal destination indicator */}
                {showLegalMoves && isLegalTarget && !piece && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none relative z-[2] h-3 w-3 rounded-full bg-[#3b4255]/35 dark:bg-[#111726]/45"
                  />
                )}
                {showLegalMoves && isLegalTarget && piece && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-1 z-[2] rounded-full border-[3px] border-[#3b4255]/45 dark:border-[#111726]/55"
                  />
                )}
              </button>
            );
          }),
        )}
      </div>

      {/* Flat Inline Pawn Promotion Picker */}
      {pendingPromotion && (
        <div
          role="dialog"
          aria-label="Choose promotion piece"
          className="absolute inset-0 z-20 flex items-center justify-center bg-[#111726]/55 p-4"
        >
          <div className="flex flex-col items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3.5">
            <span className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
              Promote Pawn
            </span>
            <div className="flex items-center gap-2">
              {PROMOTION_PIECES.map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    const { from, to } = pendingPromotion;
                    setPendingPromotion(null);
                    onMoveAttempt(from, to, promo);
                  }}
                  aria-label={`Promote to ${PIECE_NAMES[promo]}`}
                  className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]"
                >
                  <ChessPieceSvg
                    type={promo}
                    color={pendingPromotion.color}
                    pieceSet={pieceSet}
                    className="h-9 w-9"
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="cursor-pointer px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
