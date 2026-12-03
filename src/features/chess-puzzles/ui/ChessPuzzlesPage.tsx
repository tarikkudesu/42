import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowLeftRight,
  ChevronRight,
  Eye,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import { chessAudio, type ChessSoundEvent } from '../services/chessAudio';
import {
  loadBoardPreferences,
  loadPuzzleProgress,
  loadStoredDeck,
  savePuzzleProgress,
  saveStoredDeck,
  wasDeckExplicitlyCleared,
} from '../services/puzzleStorage';
import { createBuiltinStoryDeck } from '../services/storyCampaign';
import type {
  ChessBoardPreferences,
  ChessDeckStorage,
  ChessPuzzle,
  PuzzleProgressState,
} from '../types';
import { Chessboard } from './Chessboard';
import { PuzzlePathSelector } from './PuzzlePathSelector';

type BoardFeedbackKind = 'idle' | 'opponent' | 'wrong' | 'solved' | 'revealed';

interface BoardFeedback {
  kind: BoardFeedbackKind;
  message: string;
}

interface ChessPuzzlesPageProps {
  onOpenChessSettings?: () => void;
}

function getMoveSound(move: Move, boardAfter: Chess): ChessSoundEvent {
  if (boardAfter.isCheck()) return 'check';
  if (move.isPromotion()) return 'promote';
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 'castle';
  if (move.captured) return 'capture';
  return 'move';
}

const BOARD_WIDTH_CLASSES: Record<ChessBoardPreferences['boardSize'], string> = {
  compact: 'max-w-[min(100%,540px)]',
  standard: 'max-w-[min(100%,76vh,660px)]',
  large: 'max-w-[min(100%,86vh,800px)]',
  theater: 'max-w-[min(100%,92vh,880px)]',
};

export function ChessPuzzlesPage({ onOpenChessSettings }: ChessPuzzlesPageProps) {
  const [boardPrefs] = useState<ChessBoardPreferences>(() => loadBoardPreferences());

  const [deck, setDeck] = useState<ChessDeckStorage | null>(() => {
    const stored = loadStoredDeck();
    if (stored) return stored;
    if (!wasDeckExplicitlyCleared()) {
      const builtin = createBuiltinStoryDeck();
      saveStoredDeck(builtin);
      return builtin;
    }
    return null;
  });

  const [progress, setProgress] = useState<PuzzleProgressState>(() => loadPuzzleProgress());

  const [puzzleIndex, setPuzzleIndex] = useState<number>(() => {
    const storedDeck = loadStoredDeck();
    const storedProgress = loadPuzzleProgress();
    const targetDeck =
      storedDeck ?? (!wasDeckExplicitlyCleared() ? createBuiltinStoryDeck() : null);
    if (!targetDeck || targetDeck.puzzles.length === 0) return 0;
    return Math.min(Math.max(0, storedProgress.lastPuzzleIndex), targetDeck.puzzles.length - 1);
  });

  const activePuzzle: ChessPuzzle | null = deck?.puzzles[puzzleIndex] ?? null;

  const [displayFen, setDisplayFen] = useState<string>(
    () => activePuzzle?.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  );
  const [solutionStep, setSolutionStep] = useState<number>(0);
  const [orientation, setOrientation] = useState<Color>(() => activePuzzle?.solverColor ?? 'w');
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintTier, setHintTier] = useState<0 | 1 | 2>(0);
  const [wrongSquare, setWrongSquare] = useState<Square | null>(null);
  const [assistedThisAttempt, setAssistedThisAttempt] = useState<boolean>(false);
  const [boardDims, setBoardDims] = useState<{ width: number; height: number } | null>(null);
  const [feedback, setFeedback] = useState<BoardFeedback>({
    kind: 'idle',
    message: 'Find the best move.',
  });

  const replyTimeoutRef = useRef<number | null>(null);
  const wrongTimeoutRef = useRef<number | null>(null);

  const soundOpts = useMemo(
    () => ({
      enabled: boardPrefs.soundEnabled,
      volume: boardPrefs.soundVolume,
      pack: boardPrefs.soundPack,
    }),
    [boardPrefs.soundEnabled, boardPrefs.soundPack, boardPrefs.soundVolume],
  );

  const clearPendingTimers = useCallback(() => {
    if (replyTimeoutRef.current !== null) {
      window.clearTimeout(replyTimeoutRef.current);
      replyTimeoutRef.current = null;
    }
    if (wrongTimeoutRef.current !== null) {
      window.clearTimeout(wrongTimeoutRef.current);
      wrongTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPendingTimers();
    };
  }, [clearPendingTimers]);

  const initializePuzzleState = useCallback(
    (puzzle: ChessPuzzle | null, keepOrientation = false) => {
      clearPendingTimers();
      if (!puzzle) return;

      setDisplayFen(puzzle.fen);
      setSolutionStep(0);
      if (!keepOrientation) {
        setOrientation(puzzle.solverColor);
      }
      setLastMove(null);
      setHintTier(0);
      setWrongSquare(null);
      setAssistedThisAttempt(false);

      if (puzzle.setupMove) {
        const setup = puzzle.setupMove;
        setFeedback({
          kind: 'opponent',
          message: 'Playing opponent move...',
        });
        replyTimeoutRef.current = window.setTimeout(() => {
          try {
            const board = new Chess(puzzle.fen);
            const applied = board.move({
              from: setup.from,
              to: setup.to,
              promotion: setup.promotion,
            });
            setDisplayFen(board.fen());
            setLastMove({ from: applied.from, to: applied.to });
            setFeedback({
              kind: 'idle',
              message: `${applied.san} — find the best move.`,
            });
            chessAudio.play(getMoveSound(applied, board), soundOpts);
          } catch {
            setFeedback({
              kind: 'idle',
              message: 'Find the best move.',
            });
          }
        }, 260);
      } else {
        setFeedback({
          kind: 'idle',
          message: 'Find the best move.',
        });
      }
    },
    [clearPendingTimers, soundOpts],
  );

  useEffect(() => {
    if (activePuzzle) {
      initializePuzzleState(activePuzzle);
    }
  }, [activePuzzle, initializePuzzleState]);

  const updateProgress = useCallback(
    (updater: (prev: PuzzleProgressState) => PuzzleProgressState) => {
      setProgress((prev) => {
        const next = updater(prev);
        savePuzzleProgress(next);
        return next;
      });
    },
    [],
  );

  const selectPuzzleIndex = useCallback(
    (nextIndex: number) => {
      if (!deck || deck.puzzles.length === 0) return;
      const bounded = Math.min(Math.max(0, nextIndex), deck.puzzles.length - 1);
      setPuzzleIndex(bounded);
      updateProgress((prev) => ({
        ...prev,
        lastPuzzleIndex: bounded,
      }));
    },
    [deck, updateProgress],
  );

  const handleLoadBuiltin = () => {
    const builtin = createBuiltinStoryDeck();
    saveStoredDeck(builtin);
    const first = builtin.puzzles[0] ?? null;
    if (first) {
      setDisplayFen(first.fen);
      setOrientation(first.solverColor);
      setSolutionStep(0);
      setLastMove(null);
    }
    setDeck(builtin);
    setPuzzleIndex(0);
    updateProgress((prev) => ({ ...prev, lastPuzzleIndex: 0 }));
    chessAudio.play('start', soundOpts);
  };

  const handleMoveAttempt = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      if (!activePuzzle) return;
      if (
        feedback.kind === 'opponent' ||
        feedback.kind === 'solved' ||
        feedback.kind === 'revealed'
      ) {
        return;
      }

      const expected = activePuzzle.solution[solutionStep];
      if (!expected) return;

      const board = new Chess(displayFen);
      let played: Move;
      try {
        played = board.move({ from, to, promotion });
      } catch {
        return;
      }

      const matchesExpected =
        played.from === expected.from &&
        played.to === expected.to &&
        (played.promotion ?? undefined) === (expected.promotion ?? undefined);

      const isAlternateImmediateMate =
        solutionStep === activePuzzle.solution.length - 1 &&
        expected.san.endsWith('#') &&
        board.isCheckmate();

      if (!matchesExpected && !isAlternateImmediateMate) {
        chessAudio.play('wrong', soundOpts);
        setWrongSquare(to);
        setAssistedThisAttempt(true);
        setFeedback({
          kind: 'wrong',
          message: `${played.san} is incorrect.`,
        });

        updateProgress((prev) => ({
          ...prev,
          currentStreak: 0,
          statuses:
            prev.statuses[activePuzzle.id] === 'solved'
              ? prev.statuses
              : { ...prev.statuses, [activePuzzle.id]: 'failed' },
        }));

        if (wrongTimeoutRef.current !== null) {
          window.clearTimeout(wrongTimeoutRef.current);
        }
        wrongTimeoutRef.current = window.setTimeout(() => {
          setWrongSquare(null);
        }, 650);
        return;
      }

      setWrongSquare(null);
      setHintTier(0);
      setDisplayFen(board.fen());
      setLastMove({ from: played.from, to: played.to });

      const nextStep = solutionStep + 1;

      if (nextStep >= activePuzzle.solution.length || isAlternateImmediateMate) {
        chessAudio.play('solved', soundOpts);
        setSolutionStep(activePuzzle.solution.length);
        const cleanSolve = !assistedThisAttempt;
        setFeedback({
          kind: 'solved',
          message: cleanSolve ? 'Solved cleanly.' : 'Solved.',
        });

        updateProgress((prev) => {
          const alreadySolved = prev.statuses[activePuzzle.id] === 'solved';
          const nextStreak =
            !alreadySolved && cleanSolve ? prev.currentStreak + 1 : prev.currentStreak;
          return {
            ...prev,
            currentStreak: nextStreak,
            bestStreak: Math.max(prev.bestStreak, nextStreak),
            statuses: {
              ...prev.statuses,
              [activePuzzle.id]: 'solved',
            },
          };
        });
        return;
      }

      chessAudio.play(getMoveSound(played, board), soundOpts);

      const replyMove = activePuzzle.solution[nextStep];
      setSolutionStep(nextStep);
      setFeedback({
        kind: 'opponent',
        message: `${played.san}...`,
      });

      replyTimeoutRef.current = window.setTimeout(() => {
        const nextBoard = new Chess(board.fen());
        try {
          const appliedReply = nextBoard.move({
            from: replyMove.from,
            to: replyMove.to,
            promotion: replyMove.promotion,
          });
          setDisplayFen(nextBoard.fen());
          setLastMove({ from: appliedReply.from, to: appliedReply.to });
          const afterReplyStep = nextStep + 1;
          setSolutionStep(afterReplyStep);

          if (afterReplyStep >= activePuzzle.solution.length) {
            chessAudio.play('solved', soundOpts);
            const cleanSolve = !assistedThisAttempt;
            setFeedback({
              kind: 'solved',
              message: cleanSolve ? 'Solved cleanly.' : 'Solved.',
            });
            updateProgress((prev) => {
              const alreadySolved = prev.statuses[activePuzzle.id] === 'solved';
              const nextStreak =
                !alreadySolved && cleanSolve ? prev.currentStreak + 1 : prev.currentStreak;
              return {
                ...prev,
                currentStreak: nextStreak,
                bestStreak: Math.max(prev.bestStreak, nextStreak),
                statuses: {
                  ...prev.statuses,
                  [activePuzzle.id]: 'solved',
                },
              };
            });
          } else {
            chessAudio.play(getMoveSound(appliedReply, nextBoard), soundOpts);
            setFeedback({
              kind: 'idle',
              message: `${appliedReply.san} — your move.`,
            });
          }
        } catch {
          setFeedback({
            kind: 'revealed',
            message: 'Completed.',
          });
        }
      }, 300);
    },
    [
      activePuzzle,
      assistedThisAttempt,
      displayFen,
      feedback.kind,
      solutionStep,
      soundOpts,
      updateProgress,
    ],
  );

  const handleHint = () => {
    if (!activePuzzle) return;
    if (
      feedback.kind === 'solved' ||
      feedback.kind === 'revealed' ||
      feedback.kind === 'opponent'
    ) {
      return;
    }
    const nextExpected = activePuzzle.solution[solutionStep];
    if (!nextExpected) return;

    const nextTier = hintTier === 0 ? 1 : 2;
    setHintTier(nextTier);
    setAssistedThisAttempt(true);

    updateProgress((prev) => ({
      ...prev,
      currentStreak: 0,
    }));

    setFeedback({
      kind: 'idle',
      message:
        nextTier === 1
          ? `Hint: ${nextExpected.from}`
          : `Hint: ${nextExpected.from} → ${nextExpected.to}`,
    });
  };

  const handleRevealSolution = () => {
    if (!activePuzzle) return;
    clearPendingTimers();

    const board = new Chess(activePuzzle.fen);
    let last: { from: Square; to: Square } | null = null;

    if (activePuzzle.setupMove) {
      try {
        const appliedSetup = board.move({
          from: activePuzzle.setupMove.from,
          to: activePuzzle.setupMove.to,
          promotion: activePuzzle.setupMove.promotion,
        });
        last = { from: appliedSetup.from, to: appliedSetup.to };
      } catch {
        // ignore invalid setup step
      }
    }

    for (const step of activePuzzle.solution) {
      try {
        const applied = board.move({
          from: step.from,
          to: step.to,
          promotion: step.promotion,
        });
        last = { from: applied.from, to: applied.to };
      } catch {
        break;
      }
    }

    setDisplayFen(board.fen());
    setLastMove(last);
    setSolutionStep(activePuzzle.solution.length);
    setHintTier(0);
    setWrongSquare(null);
    setAssistedThisAttempt(true);
    setFeedback({
      kind: 'revealed',
      message: activePuzzle.solution.map((m) => m.san).join(' '),
    });

    updateProgress((prev) => ({
      ...prev,
      currentStreak: 0,
      statuses:
        prev.statuses[activePuzzle.id] === 'solved'
          ? prev.statuses
          : { ...prev.statuses, [activePuzzle.id]: 'failed' },
    }));
  };

  const handleNextUnsolved = () => {
    if (!deck || deck.puzzles.length === 0) return;
    for (let offset = 1; offset <= deck.puzzles.length; offset++) {
      const idx = (puzzleIndex + offset) % deck.puzzles.length;
      const candidate = deck.puzzles[idx];
      if (progress.statuses[candidate.id] !== 'solved') {
        selectPuzzleIndex(idx);
        return;
      }
    }
    selectPuzzleIndex((puzzleIndex + 1) % deck.puzzles.length);
  };

  const hintHighlight = useMemo(() => {
    if (!activePuzzle || hintTier === 0) return null;
    const expected = activePuzzle.solution[solutionStep];
    if (!expected) return null;
    return hintTier === 1
      ? { from: expected.from }
      : { from: expected.from, to: expected.to };
  }, [activePuzzle, hintTier, solutionStep]);

  const boardInteractive =
    Boolean(activePuzzle) &&
    feedback.kind !== 'opponent' &&
    feedback.kind !== 'solved' &&
    feedback.kind !== 'revealed';

  if (!deck || !activePuzzle) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <p className="text-sm text-[var(--text-secondary)]">No puzzle deck loaded.</p>
        <div className="flex items-center gap-5 text-xs font-medium">
          <button
            type="button"
            onClick={handleLoadBuiltin}
            className="cursor-pointer text-[var(--accent)] hover:underline"
          >
            Load Built-in Puzzles
          </button>
          {onOpenChessSettings && (
            <button
              type="button"
              onClick={onOpenChessSettings}
              className="cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              Import PGN in Chess Settings
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-between gap-2 overflow-hidden">
      {/* Massive Viewport-Fitted Board + Bare Inline Strip Directly on Monobackground */}
      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-2">
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">
          <Chessboard
            fen={displayFen}
            orientation={orientation}
            interactive={boardInteractive}
            boardTheme={boardPrefs.boardTheme}
            pieceSet={boardPrefs.pieceSet}
            boardSize={boardPrefs.boardSize}
            coordPosition={boardPrefs.coordPosition}
            frameStyle={boardPrefs.frameStyle}
            showCoordinates={boardPrefs.showCoordinates}
            showLegalMoves={boardPrefs.showLegalMoves}
            showLastMove={boardPrefs.showLastMove}
            lastMove={lastMove}
            hintSquares={hintHighlight}
            wrongSquare={wrongSquare}
            fitContainer
            onRenderedSizeChange={setBoardDims}
            onMoveAttempt={handleMoveAttempt}
          />
        </div>

        {/* Minimal Unboxed Status & Action Line Beneath the Board */}
        <div
          style={boardDims ? { width: boardDims.width } : undefined}
          className={`flex w-full shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs ${
            boardDims ? '' : BOARD_WIDTH_CLASSES[boardPrefs.boardSize]
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`inline-block h-3 w-3 rounded-[2px] border border-[var(--border-strong)] ${
                activePuzzle.solverColor === 'w' ? 'bg-[#fbf8f1]' : 'bg-[#252b3b]'
              }`}
            />
            <span className="font-mono text-[var(--text-muted)] tabular-nums">
              #{puzzleIndex + 1}
            </span>
            <span
              role="status"
              aria-live="polite"
              className={`font-medium ${
                feedback.kind === 'solved'
                  ? 'text-[var(--status-success)]'
                  : feedback.kind === 'wrong'
                    ? 'text-[var(--status-danger)]'
                    : feedback.kind === 'revealed'
                      ? 'text-[var(--status-warning)]'
                      : 'text-[var(--text-primary)]'
              }`}
            >
              {feedback.message}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[var(--text-secondary)]">
            <button
              type="button"
              disabled={!boardInteractive}
              onClick={handleHint}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-35"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>Hint</span>
            </button>
            <button
              type="button"
              onClick={() => initializePuzzleState(activePuzzle, true)}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              disabled={feedback.kind === 'solved' || feedback.kind === 'revealed'}
              onClick={handleRevealSolution}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-35"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Solution</span>
            </button>
            <button
              type="button"
              onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Flip</span>
            </button>
            <button
              type="button"
              onClick={handleNextUnsolved}
              className={`inline-flex cursor-pointer items-center gap-1 font-semibold ${
                feedback.kind === 'solved'
                  ? 'text-[var(--accent)] hover:underline'
                  : 'hover:text-[var(--text-primary)]'
              }`}
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal Numbered Constellation Timeline Under the Board */}
      <div className="flex w-full shrink-0 justify-center">
        <PuzzlePathSelector
          puzzles={deck.puzzles}
          currentIndex={puzzleIndex}
          statuses={progress.statuses}
          onSelectIndex={selectPuzzleIndex}
        />
      </div>
    </div>
  );
}
