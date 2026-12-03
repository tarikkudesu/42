import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import {
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  Copy,
  Flag,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { chessAudio, type ChessSoundEvent } from '../services/chessAudio';
import { loadStockfishPreferences, saveStockfishPreferences } from '../services/puzzleStorage';
import {
  CONCRETE_STYLE_LABELS,
  STOCKFISH_DIFFICULTIES,
  StockfishEngineClient,
  rollConcreteStyle,
  type ConcreteStyleId,
  type EngineEval,
} from '../services/stockfishEngine';
import type {
  ChessBoardPreferences,
  SideChoice,
  StockfishDifficultyId,
  StockfishPreferences,
  TimeControlId,
} from '../types';
import { ChessPieceSvg } from './ChessPieceSvg';
import { Chessboard } from './Chessboard';

interface StockfishPlayPanelProps {
  boardPrefs: ChessBoardPreferences;
  onToggleMute?: () => void;
  onOpenChessSettings?: () => void;
}

interface RecordedMove {
  san: string;
  from: Square;
  to: Square;
  color: Color;
  fenAfter: string;
}

interface TimeControlOption {
  id: TimeControlId;
  label: string;
  initialMs: number;
  incrementMs: number;
}

const TIME_CONTROLS: TimeControlOption[] = [
  { id: 'untimed', label: 'Untimed', initialMs: 0, incrementMs: 0 },
  { id: 'rapid10', label: '10+0', initialMs: 10 * 60 * 1000, incrementMs: 0 },
  { id: 'blitz5', label: '5+3', initialMs: 5 * 60 * 1000, incrementMs: 3000 },
  { id: 'blitz3', label: '3+2', initialMs: 3 * 60 * 1000, incrementMs: 2000 },
];

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const START_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

function resolveSideColor(choice: SideChoice): Color {
  if (choice === 'random') return Math.random() < 0.5 ? 'w' : 'b';
  return choice;
}

function formatClock(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function resolveSoundForMove(move: Move, resultingBoard: Chess): ChessSoundEvent {
  if (resultingBoard.isCheck()) return 'check';
  if (move.isPromotion()) return 'promote';
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 'castle';
  if (move.captured) return 'capture';
  return 'move';
}

function getCapturedSummary(fen: string) {
  const board = new Chess(fen);
  const counts: Record<Color, Record<Exclude<PieceSymbol, 'k'>, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };
  let whiteMat = 0;
  let blackMat = 0;

  for (const row of board.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      counts[cell.color][cell.type]++;
      if (cell.color === 'w') whiteMat += PIECE_VALUES[cell.type];
      else blackMat += PIECE_VALUES[cell.type];
    }
  }

  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];

  (['q', 'r', 'b', 'n', 'p'] as const).forEach((type) => {
    const blackLost = Math.max(0, START_COUNTS[type] - counts.b[type]);
    for (let i = 0; i < blackLost; i++) capturedByWhite.push(type);

    const whiteLost = Math.max(0, START_COUNTS[type] - counts.w[type]);
    for (let i = 0; i < whiteLost; i++) capturedByBlack.push(type);
  });

  return {
    capturedByWhite,
    capturedByBlack,
    whiteLead: whiteMat - blackMat,
  };
}

function formatEvalText(evalState: EngineEval): string {
  if (evalState.mate !== null) {
    const absM = Math.abs(evalState.mate);
    return evalState.mate > 0 ? `+M${absM}` : `-M${absM}`;
  }
  const cp = evalState.cp ?? 0;
  const pawns = cp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

function computeWhiteBarPercent(evalState: EngineEval): number {
  if (evalState.mate !== null) {
    return evalState.mate > 0 ? 96 : 4;
  }
  const cp = evalState.cp ?? 0;
  const clamped = Math.max(-1000, Math.min(1000, cp));
  const pct = 50 + 46 * (2 / (1 + Math.exp(-0.0045 * clamped)) - 1);
  return Math.max(4, Math.min(96, pct));
}

export function StockfishPlayPanel({
  boardPrefs,
  onToggleMute,
  onOpenChessSettings,
}: StockfishPlayPanelProps) {
  const [stockfishPrefs, setStockfishPrefs] = useState<StockfishPreferences>(() =>
    loadStockfishPreferences(),
  );
  const [activePersona, setActivePersona] = useState<ConcreteStyleId>(() => rollConcreteStyle());

  const initialColorRef = useRef<Color | null>(null);
  if (initialColorRef.current === null) {
    initialColorRef.current = resolveSideColor(stockfishPrefs.sideChoice);
  }
  const initialColor = initialColorRef.current;

  const [playerColor, setPlayerColor] = useState<Color>(initialColor);
  const [orientation, setOrientation] = useState<Color>(initialColor);
  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [moveHistory, setMoveHistory] = useState<RecordedMove[]>([]);
  const [reviewPly, setReviewPly] = useState<number | null>(null);

  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [gameOverReason, setGameOverReason] = useState<string | null>(null);
  const [winner, setWinner] = useState<Color | 'draw' | null>(null);

  const [evalState, setEvalState] = useState<EngineEval>({
    cp: 0,
    mate: null,
    depth: 0,
    bestMoveUci: '',
  });
  const [hintSquares, setHintSquares] = useState<{ from: Square; to: Square } | null>(null);
  const [hintLoading, setHintLoading] = useState<boolean>(false);
  const [copiedPgn, setCopiedPgn] = useState<boolean>(false);
  const [boardDims, setBoardDims] = useState<{ width: number; height: number } | null>(null);

  const initialTcMs =
    TIME_CONTROLS.find((t) => t.id === stockfishPrefs.timeControl)?.initialMs ?? 0;
  const [whiteMs, setWhiteMs] = useState<number>(initialTcMs);
  const [blackMs, setBlackMs] = useState<number>(initialTcMs);

  const engineRef = useRef<StockfishEngineClient | null>(null);
  const gameIdRef = useRef<number>(1);
  const thinkTimerRef = useRef<number | null>(null);
  const autoOpenedBlackRef = useRef<boolean>(false);

  const difficulty = stockfishPrefs.difficulty;
  const stylePref = stockfishPrefs.style;
  const timeControlId = stockfishPrefs.timeControl;
  const showEvalBar = stockfishPrefs.showEvalBar;

  const soundOpts = useMemo(
    () => ({
      enabled: boardPrefs.soundEnabled,
      volume: boardPrefs.soundVolume,
      pack: boardPrefs.soundPack,
    }),
    [boardPrefs.soundEnabled, boardPrefs.soundPack, boardPrefs.soundVolume],
  );

  useEffect(() => {
    const client = new StockfishEngineClient();
    engineRef.current = client;
    return () => {
      if (thinkTimerRef.current !== null) window.clearTimeout(thinkTimerRef.current);
      client.terminate();
      engineRef.current = null;
    };
  }, []);

  const currentBoard = useMemo(() => new Chess(fen), [fen]);
  const currentTurn = currentBoard.turn();
  const isGameOver = gameOverReason !== null;
  const effectiveStyle: ConcreteStyleId = stylePref === 'varied' ? activePersona : stylePref;

  const displayedFen = useMemo(() => {
    if (reviewPly === null) return fen;
    if (reviewPly <= 0) return new Chess().fen();
    return moveHistory[reviewPly - 1]?.fenAfter ?? fen;
  }, [fen, moveHistory, reviewPly]);

  const displayedLastMove = useMemo(() => {
    if (reviewPly !== null) {
      const m = moveHistory[reviewPly - 1];
      return m ? { from: m.from, to: m.to } : null;
    }
    const last = moveHistory[moveHistory.length - 1];
    return last ? { from: last.from, to: last.to } : null;
  }, [moveHistory, reviewPly]);

  const evaluateGameEnd = useCallback(
    (board: Chess, humanColor: Color): boolean => {
      if (board.isCheckmate()) {
        const winColor: Color = board.turn() === 'w' ? 'b' : 'w';
        setWinner(winColor);
        setGameOverReason(
          winColor === humanColor
            ? 'Checkmate! You defeated Stockfish.'
            : 'Checkmate. Stockfish wins this round.',
        );
        chessAudio.play(winColor === humanColor ? 'victory' : 'defeat', soundOpts);
        return true;
      }
      if (board.isStalemate()) {
        setWinner('draw');
        setGameOverReason('Draw by stalemate.');
        chessAudio.play('draw', soundOpts);
        return true;
      }
      if (board.isThreefoldRepetition()) {
        setWinner('draw');
        setGameOverReason('Draw by threefold repetition.');
        chessAudio.play('draw', soundOpts);
        return true;
      }
      if (board.isInsufficientMaterial()) {
        setWinner('draw');
        setGameOverReason('Draw by insufficient material.');
        chessAudio.play('draw', soundOpts);
        return true;
      }
      if (board.isDraw()) {
        setWinner('draw');
        setGameOverReason('Draw by 50-move rule.');
        chessAudio.play('draw', soundOpts);
        return true;
      }
      return false;
    },
    [soundOpts],
  );

  const triggerEngineMove = useCallback(
    async (
      targetFen: string,
      ply: number,
      humanColor: Color,
      gameId: number,
      persona: ConcreteStyleId,
      diff: StockfishDifficultyId,
    ) => {
      const client = engineRef.current;
      if (!client) return;

      setIsThinking(true);
      setEngineError(null);

      const startedAt = performance.now();
      try {
        const result = await client.chooseMove({
          fen: targetFen,
          difficulty: diff,
          style: persona,
          ply,
        });

        if (gameIdRef.current !== gameId) return;

        const elapsed = performance.now() - startedAt;
        const minDelay = 360;
        if (elapsed < minDelay) {
          await new Promise<void>((res) => {
            thinkTimerRef.current = window.setTimeout(res, minDelay - elapsed);
          });
        }

        if (gameIdRef.current !== gameId) return;

        const nextBoard = new Chess(targetFen);
        const applied = nextBoard.move({
          from: result.move.from,
          to: result.move.to,
          promotion: result.move.promotion,
        });

        const nextFen = nextBoard.fen();
        setFen(nextFen);
        setEvalState(result.eval);
        setMoveHistory((prev) => [
          ...prev,
          {
            san: applied.san,
            from: applied.from,
            to: applied.to,
            color: applied.color,
            fenAfter: nextFen,
          },
        ]);

        const tc = TIME_CONTROLS.find((t) => t.id === timeControlId);
        if (tc && tc.initialMs > 0 && tc.incrementMs > 0) {
          if (applied.color === 'w') setWhiteMs((ms) => ms + tc.incrementMs);
          else setBlackMs((ms) => ms + tc.incrementMs);
        }

        setIsThinking(false);

        const ended = evaluateGameEnd(nextBoard, humanColor);
        if (!ended) {
          chessAudio.play(resolveSoundForMove(applied, nextBoard), soundOpts);
        }
      } catch (err) {
        if (gameIdRef.current !== gameId) return;
        setIsThinking(false);
        setEngineError(
          err instanceof Error ? err.message : 'Stockfish failed to produce a move.',
        );
      }
    },
    [evaluateGameEnd, soundOpts, timeControlId],
  );

  // If saved settings start the user as Black, let Stockfish make White's opening move on mount
  useEffect(() => {
    if (autoOpenedBlackRef.current) return;
    autoOpenedBlackRef.current = true;
    if (initialColor === 'b') {
      const startFen = new Chess().fen();
      void triggerEngineMove(startFen, 0, 'b', gameIdRef.current, effectiveStyle, difficulty);
    }
  }, [difficulty, effectiveStyle, initialColor, triggerEngineMove]);

  // Clock countdown interval when timed & moves have started
  useEffect(() => {
    if (timeControlId === 'untimed' || isGameOver || moveHistory.length === 0) return;

    const interval = window.setInterval(() => {
      if (currentTurn === 'w') {
        setWhiteMs((prev) => {
          if (prev <= 200) {
            setWinner('b');
            setGameOverReason('White ran out of time. Black wins.');
            chessAudio.play(playerColor === 'b' ? 'victory' : 'defeat', soundOpts);
            return 0;
          }
          return prev - 200;
        });
      } else {
        setBlackMs((prev) => {
          if (prev <= 200) {
            setWinner('w');
            setGameOverReason('Black ran out of time. White wins.');
            chessAudio.play(playerColor === 'w' ? 'victory' : 'defeat', soundOpts);
            return 0;
          }
          return prev - 200;
        });
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [currentTurn, isGameOver, moveHistory.length, playerColor, soundOpts, timeControlId]);

  const startNewGame = useCallback(() => {
    if (thinkTimerRef.current !== null) {
      window.clearTimeout(thinkTimerRef.current);
      thinkTimerRef.current = null;
    }
    engineRef.current?.stopSearch();

    const latestPrefs = loadStockfishPreferences();
    setStockfishPrefs(latestPrefs);

    const nextGameId = ++gameIdRef.current;
    const resolvedColor = resolveSideColor(latestPrefs.sideChoice);
    const freshPersona =
      latestPrefs.style === 'varied'
        ? rollConcreteStyle()
        : (latestPrefs.style as ConcreteStyleId);
    setActivePersona(freshPersona);

    const startFen = new Chess().fen();
    const tc = TIME_CONTROLS.find((t) => t.id === latestPrefs.timeControl);

    setPlayerColor(resolvedColor);
    setOrientation(resolvedColor);
    setFen(startFen);
    setMoveHistory([]);
    setReviewPly(null);
    setIsThinking(false);
    setEngineError(null);
    setGameOverReason(null);
    setWinner(null);
    setHintSquares(null);
    setEvalState({ cp: 0, mate: null, depth: 0, bestMoveUci: '' });
    setWhiteMs(tc?.initialMs ?? 0);
    setBlackMs(tc?.initialMs ?? 0);

    chessAudio.play('start', soundOpts);
    void engineRef.current?.newGame();

    if (resolvedColor === 'b') {
      void triggerEngineMove(
        startFen,
        0,
        resolvedColor,
        nextGameId,
        freshPersona,
        latestPrefs.difficulty,
      );
    }
  }, [soundOpts, triggerEngineMove]);

  const handlePlayerMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      if (isGameOver || isThinking || reviewPly !== null) return;
      if (currentTurn !== playerColor) return;

      const nextBoard = new Chess(fen);
      let played: Move;
      try {
        played = nextBoard.move({ from, to, promotion });
      } catch {
        return;
      }

      const nextFen = nextBoard.fen();
      const nextPly = moveHistory.length + 1;
      setHintSquares(null);
      setFen(nextFen);
      setMoveHistory((prev) => [
        ...prev,
        {
          san: played.san,
          from: played.from,
          to: played.to,
          color: played.color,
          fenAfter: nextFen,
        },
      ]);

      const tc = TIME_CONTROLS.find((t) => t.id === timeControlId);
      if (tc && tc.initialMs > 0 && tc.incrementMs > 0) {
        if (played.color === 'w') setWhiteMs((ms) => ms + tc.incrementMs);
        else setBlackMs((ms) => ms + tc.incrementMs);
      }

      const ended = evaluateGameEnd(nextBoard, playerColor);
      if (ended) return;

      chessAudio.play(resolveSoundForMove(played, nextBoard), soundOpts);

      void triggerEngineMove(
        nextFen,
        nextPly,
        playerColor,
        gameIdRef.current,
        effectiveStyle,
        difficulty,
      );
    },
    [
      currentTurn,
      difficulty,
      effectiveStyle,
      evaluateGameEnd,
      fen,
      isGameOver,
      isThinking,
      moveHistory.length,
      playerColor,
      reviewPly,
      soundOpts,
      timeControlId,
      triggerEngineMove,
    ],
  );

  const handleTakeback = () => {
    if (isThinking || moveHistory.length === 0) return;

    let pliesToUndo = 2;
    if (moveHistory[moveHistory.length - 1].color === playerColor) {
      pliesToUndo = 1;
    }
    const targetLen = Math.max(0, moveHistory.length - pliesToUndo);
    const trimmed = moveHistory.slice(0, targetLen);
    const restoredFen =
      trimmed.length > 0 ? trimmed[trimmed.length - 1].fenAfter : new Chess().fen();

    setMoveHistory(trimmed);
    setFen(restoredFen);
    setReviewPly(null);
    setGameOverReason(null);
    setWinner(null);
    setHintSquares(null);
    setEngineError(null);
  };

  const handleHint = async () => {
    if (isGameOver || isThinking || hintLoading || currentTurn !== playerColor) return;
    const client = engineRef.current;
    if (!client) return;

    setHintLoading(true);
    try {
      const analysis = await client.analyzePosition(fen, 12);
      setEvalState(analysis);
      if (analysis.bestMoveUci.length >= 4) {
        setHintSquares({
          from: analysis.bestMoveUci.slice(0, 2) as Square,
          to: analysis.bestMoveUci.slice(2, 4) as Square,
        });
      }
    } catch {
      // ignore hint errors
    } finally {
      setHintLoading(false);
    }
  };

  const handleResign = () => {
    if (isGameOver) return;
    engineRef.current?.stopSearch();
    setIsThinking(false);
    const engineColor: Color = playerColor === 'w' ? 'b' : 'w';
    setWinner(engineColor);
    setGameOverReason('You resigned. Stockfish wins.');
    chessAudio.play('defeat', soundOpts);
  };

  const toggleEvalBar = () => {
    setStockfishPrefs((prev) => {
      const next = { ...prev, showEvalBar: !prev.showEvalBar };
      saveStockfishPreferences(next);
      return next;
    });
  };

  const handleCopyPgn = async () => {
    const pairs: string[] = [];
    for (let i = 0; i < moveHistory.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const w = moveHistory[i]?.san ?? '';
      const b = moveHistory[i + 1]?.san ?? '';
      pairs.push(b ? `${num}. ${w} ${b}` : `${num}. ${w}`);
    }
    try {
      await navigator.clipboard.writeText(pairs.join(' '));
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const captured = useMemo(() => getCapturedSummary(displayedFen), [displayedFen]);
  const topColor: Color = orientation === 'w' ? 'b' : 'w';
  const bottomColor: Color = orientation;

  const renderPlayerStrip = (color: Color) => {
    const isHuman = color === playerColor;
    const isTurn = !isGameOver && currentTurn === color && reviewPly === null;
    const capturedPieces = color === 'w' ? captured.capturedByWhite : captured.capturedByBlack;
    const lead = color === 'w' ? captured.whiteLead : -captured.whiteLead;
    const clockMs = color === 'w' ? whiteMs : blackMs;

    return (
      <div className="flex w-full items-center justify-between gap-3 px-0.5 py-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-3 w-3 shrink-0 rounded-[2px] border border-[var(--border-strong)] ${
              color === 'w' ? 'bg-[#fbf8f1]' : 'bg-[#252b3b]'
            }`}
          />
          <span className="truncate font-serif text-xs font-semibold text-[var(--text-primary)]">
            {isHuman
              ? `You (${color === 'w' ? 'White' : 'Black'})`
              : `Stockfish 19 · ${STOCKFISH_DIFFICULTIES[difficulty].label}`}
          </span>
          {!isHuman && (
            <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
              · {CONCRETE_STYLE_LABELS[effectiveStyle]}
            </span>
          )}
          {isTurn && (
            <span className="text-[11px] font-semibold text-[var(--accent)]">
              {!isHuman && isThinking ? '· Thinking...' : '· To move'}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {capturedPieces.length > 0 && (
            <div className="hidden items-center sm:flex">
              <div className="flex items-center -space-x-1">
                {capturedPieces.slice(0, 12).map((p, idx) => (
                  <ChessPieceSvg
                    key={`${p}-${idx}`}
                    type={p}
                    color={color === 'w' ? 'b' : 'w'}
                    pieceSet={boardPrefs.pieceSet}
                    className="h-3.5 w-3.5"
                  />
                ))}
              </div>
              {lead > 0 && (
                <span className="ml-1 font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                  +{lead}
                </span>
              )}
            </div>
          )}

          {timeControlId !== 'untimed' && (
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                isTurn ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {formatClock(clockMs)}
            </span>
          )}
        </div>
      </div>
    );
  };

  const movePairs = useMemo(() => {
    const rows: { num: number; white?: RecordedMove; black?: RecordedMove; wIdx: number; bIdx: number }[] = [];
    for (let i = 0; i < moveHistory.length; i += 2) {
      rows.push({
        num: Math.floor(i / 2) + 1,
        white: moveHistory[i],
        black: moveHistory[i + 1],
        wIdx: i + 1,
        bIdx: i + 2,
      });
    }
    return rows;
  }, [moveHistory]);

  const whiteBarPct = computeWhiteBarPercent(evalState);
  const boardInteractive =
    !isGameOver && !isThinking && reviewPly === null && currentTurn === playerColor;
  const tcLabel = TIME_CONTROLS.find((t) => t.id === timeControlId)?.label ?? 'Untimed';

  const stripWidthStyle = boardDims
    ? { width: boardDims.width + (showEvalBar ? 24 : 0) }
    : undefined;

  return (
    <div className="grid h-full min-h-0 grid-cols-1 items-stretch gap-6 overflow-hidden lg:grid-cols-[minmax(0,1fr)_280px]">
      {/* Left Focal Column: Viewport-Fitted Big Chessboard + Compact Player Strips */}
      <div className="flex h-full min-h-0 min-w-0 flex-col items-center justify-center gap-1.5">
        <div style={stripWidthStyle} className="w-full shrink-0">
          {renderPlayerStrip(topColor)}
        </div>

        <div className="flex min-h-0 w-full flex-1 items-center justify-center gap-2">
          {showEvalBar && (
            <div
              aria-label={`Position evaluation: ${formatEvalText(evalState)}`}
              style={boardDims ? { height: boardDims.height } : undefined}
              className={`relative flex w-4 shrink-0 flex-col overflow-hidden rounded-[2px] border border-[var(--border-default)] bg-[#252b3b] ${
                boardDims ? '' : 'h-full'
              }`}
            >
              <div
                className="w-full transition-all duration-300"
                style={{
                  height: orientation === 'w' ? `${100 - whiteBarPct}%` : `${whiteBarPct}%`,
                  backgroundColor: orientation === 'w' ? '#252b3b' : '#fbf8f1',
                }}
              />
              <div
                className="w-full flex-1 transition-all duration-300"
                style={{
                  backgroundColor: orientation === 'w' ? '#fbf8f1' : '#252b3b',
                }}
              />
              <span className="pointer-events-none absolute inset-x-0 bottom-1 text-center font-mono text-[8px] font-bold text-[#6c5b3f] tabular-nums mix-blend-difference">
                {formatEvalText(evalState)}
              </span>
            </div>
          )}

          <div className="flex h-full min-h-0 min-w-0 flex-1 items-center justify-center">
            <Chessboard
              fen={displayedFen}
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
              lastMove={displayedLastMove}
              hintSquares={hintSquares}
              fitContainer
              onRenderedSizeChange={setBoardDims}
              onMoveAttempt={handlePlayerMove}
            />
          </div>
        </div>

        <div style={stripWidthStyle} className="w-full shrink-0">
          {renderPlayerStrip(bottomColor)}
        </div>
      </div>

      {/* Right Column: Slim Monobackground Status, Inline Actions & Internally Scrollable Move History */}
      <div className="flex h-full min-h-0 min-w-0 flex-col gap-3.5 overflow-hidden pt-1">
        {/* Status & Current Engine Profile */}
        <div className="space-y-1.5 border-b border-[var(--border-hairline)] pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isThinking && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)] motion-reduce:animate-none" />
              )}
              <span className="font-serif text-base font-semibold text-[var(--text-primary)]">
                {isGameOver
                  ? winner === 'draw'
                    ? 'Game Drawn'
                    : winner === playerColor
                      ? 'Victory'
                      : 'Stockfish Wins'
                  : isThinking
                    ? 'Calculating...'
                    : reviewPly !== null
                      ? `Move ${reviewPly}`
                      : currentTurn === playerColor
                        ? 'Your Move'
                        : "Engine's Turn"}
              </span>
            </div>

            {evalState.depth > 0 && (
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                {formatEvalText(evalState)} · d{evalState.depth}
              </span>
            )}
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            {STOCKFISH_DIFFICULTIES[difficulty].label} ({STOCKFISH_DIFFICULTIES[difficulty].eloLabel}) ·{' '}
            {CONCRETE_STYLE_LABELS[effectiveStyle]} · {tcLabel}
          </p>

          {gameOverReason && (
            <p className="text-xs font-medium text-[var(--accent)]">{gameOverReason}</p>
          )}
          {engineError && (
            <div className="flex items-center gap-1.5 text-xs text-[var(--status-danger)]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{engineError}</span>
            </div>
          )}
        </div>

        {/* Clean Unboxed Controls */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-[var(--border-hairline)] pb-3 text-xs text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={startNewGame}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{moveHistory.length > 0 ? 'New Match' : 'Start Match'}</span>
          </button>

          <button
            type="button"
            disabled={isThinking || moveHistory.length === 0}
            onClick={handleTakeback}
            className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-35 whitespace-nowrap"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Takeback</span>
          </button>

          <button
            type="button"
            disabled={!boardInteractive || hintLoading}
            onClick={() => void handleHint()}
            className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-35 whitespace-nowrap"
          >
            {hintLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
            ) : (
              <Lightbulb className="h-3.5 w-3.5" />
            )}
            <span>Hint</span>
          </button>

          <button
            type="button"
            onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
            className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Flip</span>
          </button>

          <button
            type="button"
            onClick={toggleEvalBar}
            className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap ${
              showEvalBar ? 'font-medium text-[var(--text-primary)]' : 'hover:text-[var(--text-primary)]'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Eval</span>
          </button>

          {!isGameOver && moveHistory.length > 0 && (
            <button
              type="button"
              onClick={handleResign}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--status-danger)] whitespace-nowrap"
            >
              <Flag className="h-3.5 w-3.5" />
              <span>Resign</span>
            </button>
          )}

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              {boardPrefs.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span>{boardPrefs.soundEnabled ? 'Sound' : 'Muted'}</span>
            </button>
          )}

          {onOpenChessSettings && (
            <button
              type="button"
              onClick={onOpenChessSettings}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Settings</span>
            </button>
          )}
        </div>

        {/* Move History */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
          <div className="flex shrink-0 items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-medium uppercase tracking-[0.08em]">
              Moves ({moveHistory.length})
            </span>
            <div className="flex items-center gap-3">
              {reviewPly !== null && (
                <button
                  type="button"
                  onClick={() => setReviewPly(null)}
                  className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Live</span>
                </button>
              )}
              {moveHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleCopyPgn()}
                  className="inline-flex cursor-pointer items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copiedPgn ? 'Copied' : 'PGN'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1 font-mono text-xs tabular-nums">
            {movePairs.length === 0 ? (
              <p className="py-4 font-sans text-xs text-[var(--text-muted)]">
                Make a move on the board to begin. Engine difficulty, style, side, and clock are configured in Chess Settings.
              </p>
            ) : (
              <div className="grid grid-cols-[32px_1fr_1fr] gap-y-0.5">
                {movePairs.map((pair) => (
                  <div key={pair.num} className="contents">
                    <span className="py-1 text-[var(--text-muted)]">{pair.num}.</span>
                    <button
                      type="button"
                      onClick={() =>
                        setReviewPly(pair.wIdx === moveHistory.length ? null : pair.wIdx)
                      }
                      className={`cursor-pointer px-1.5 py-1 text-left ${
                        (reviewPly ?? moveHistory.length) === pair.wIdx
                          ? 'font-semibold text-[var(--accent)] underline'
                          : 'text-[var(--text-primary)] hover:text-[var(--accent)]'
                      }`}
                    >
                      {pair.white?.san}
                    </button>
                    {pair.black ? (
                      <button
                        type="button"
                        onClick={() =>
                          setReviewPly(pair.bIdx === moveHistory.length ? null : pair.bIdx)
                        }
                        className={`cursor-pointer px-1.5 py-1 text-left ${
                          (reviewPly ?? moveHistory.length) === pair.bIdx
                            ? 'font-semibold text-[var(--accent)] underline'
                            : 'text-[var(--text-primary)] hover:text-[var(--accent)]'
                        }`}
                      >
                        {pair.black.san}
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
