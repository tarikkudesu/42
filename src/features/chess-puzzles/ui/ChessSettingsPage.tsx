import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { getAppBridge, isElectronHost } from '../../../shared/services/bridge';
import { Button } from '../../../shared/ui';
import { chessAudio } from '../services/chessAudio';
import { parseFenPgnPuzzlesAsync } from '../services/pgnParser';
import {
  clearStoredDeck,
  loadBoardPreferences,
  loadPuzzleProgress,
  loadStockfishPreferences,
  loadStoredDeck,
  resetPuzzleProgress,
  saveBoardPreferences,
  savePuzzleProgress,
  saveStockfishPreferences,
  saveStoredDeck,
} from '../services/puzzleStorage';
import {
  STOCKFISH_DIFFICULTIES,
  STOCKFISH_STYLES,
} from '../services/stockfishEngine';
import { createBuiltinStoryDeck } from '../services/storyCampaign';
import type {
  ChessBoardPreferences,
  ChessDeckStorage,
  PgnErrorDetail,
  PuzzleProgressState,
  StockfishDifficultyId,
  StockfishPreferences,
  TimeControlId,
} from '../types';
import { BoardCustomizationPanel } from './BoardCustomizationPanel';
import { Chessboard } from './Chessboard';

interface UploadJobState {
  fileName: string;
  fileSize: number;
  phase: 'reading' | 'parsing';
  processedBlocks: number;
  totalBlocks: number;
  validCount: number;
  skippedCount: number;
}

interface UploadErrorReport {
  message: string;
  samples: PgnErrorDetail[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type SettingsSection = 'board' | 'stockfish' | 'deck';

export function ChessSettingsPage() {
  const [activeSection, setActiveSection] = useState<SettingsSection>('board');
  const [boardPrefs, setBoardPrefs] = useState<ChessBoardPreferences>(() => loadBoardPreferences());
  const [stockfishPrefs, setStockfishPrefs] = useState<StockfishPreferences>(() =>
    loadStockfishPreferences(),
  );
  const [deck, setDeck] = useState<ChessDeckStorage | null>(() => loadStoredDeck());
  const [progress, setProgress] = useState<PuzzleProgressState>(() => loadPuzzleProgress());
  const [pgnTextInput, setPgnTextInput] = useState<string>('');
  const [uploadJob, setUploadJob] = useState<UploadJobState | null>(null);
  const [uploadError, setUploadError] = useState<UploadErrorReport | null>(null);
  const [showErrors, setShowErrors] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
    };
  }, []);

  const updateBoardPrefs = useCallback((patch: Partial<ChessBoardPreferences>) => {
    setBoardPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveBoardPreferences(next);
      return next;
    });
  }, []);

  const updateStockfishPrefs = useCallback((patch: Partial<StockfishPreferences>) => {
    setStockfishPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveStockfishPreferences(next);
      return next;
    });
  }, []);

  const parsePgnText = useCallback(
    async (
      fileName: string,
      fileSize: number,
      text: string,
      controller: AbortController,
    ) => {
      if (controller.signal.aborted) {
        setUploadJob(null);
        return;
      }

      const parsed = await parseFenPgnPuzzlesAsync(text, {
        signal: controller.signal,
        onProgress: (p) => {
          setUploadJob({
            fileName,
            fileSize,
            phase: 'parsing',
            processedBlocks: p.processedBlocks,
            totalBlocks: p.totalBlocks,
            validCount: p.validCount,
            skippedCount: p.skippedCount,
          });
        },
      });

      if (parsed.cancelled || controller.signal.aborted) {
        setUploadJob(null);
        return;
      }

      if (parsed.puzzles.length === 0) {
        const message =
          parsed.totalBlocks === 0
            ? 'No PGN entries found in this file.'
            : `No valid FEN-tagged puzzles found (${parsed.skippedNoFen} missing FEN, ${parsed.skippedInvalidFen} invalid FEN, ${parsed.skippedNoMoves} move errors).`;
        setUploadError({
          message,
          samples: parsed.errorSamples,
        });
        setUploadJob(null);
        return;
      }

      const skippedCount =
        parsed.skippedNoFen + parsed.skippedInvalidFen + parsed.skippedNoMoves;

      const baseDeck: ChessDeckStorage = {
        fileName,
        uploadedAt: Date.now(),
        puzzles: parsed.puzzles,
        totalBlocks: parsed.totalBlocks,
        skippedCount,
        errorBreakdown: {
          noFen: parsed.skippedNoFen,
          invalidFen: parsed.skippedInvalidFen,
          noMoves: parsed.skippedNoMoves,
        },
        errorSamples: parsed.errorSamples,
      };

      const persistResult = saveStoredDeck(baseDeck);
      setDeck({
        ...baseDeck,
        persistedSubset: persistResult.partial,
      });
      setProgress((prev) => {
        const next = { ...prev, lastPuzzleIndex: 0 };
        savePuzzleProgress(next);
        return next;
      });
      setStatusNotice(`Loaded ${parsed.puzzles.length.toLocaleString()} puzzles from ${fileName}.`);
    },
    [],
  );

  const handlePgnFile = useCallback(
    async (file: File) => {
      uploadAbortRef.current?.abort();
      const controller = new AbortController();
      uploadAbortRef.current = controller;

      setUploadError(null);
      setStatusNotice(null);
      setShowErrors(false);
      setUploadJob({
        fileName: file.name,
        fileSize: file.size,
        phase: 'reading',
        processedBlocks: 0,
        totalBlocks: 0,
        validCount: 0,
        skippedCount: 0,
      });

      await new Promise((resolve) => window.setTimeout(resolve, 0));
      if (controller.signal.aborted) {
        setUploadJob(null);
        return;
      }

      try {
        const text = await file.text();
        await parsePgnText(file.name, file.size, text, controller);
      } catch (err) {
        setUploadError({
          message:
            err instanceof Error
              ? `Could not read PGN file: ${err.message}`
              : 'Could not read or parse the selected PGN file.',
          samples: [],
        });
      } finally {
        if (uploadAbortRef.current === controller) {
          uploadAbortRef.current = null;
        }
        setUploadJob(null);
      }
    },
    [parsePgnText],
  );

  const handleOpenFilePicker = useCallback(async () => {
    const bridge = getAppBridge();
    if (isElectronHost() && typeof bridge.openPgnFile === 'function') {
      setUploadError(null);
      setStatusNotice(null);
      setShowErrors(false);
      try {
        const result = await bridge.openPgnFile();
        if (result.cancelled || typeof result.content !== 'string') {
          return;
        }
        const fileName = result.fileName || 'puzzles.pgn';
        const fileSize = result.fileSize ?? result.content.length;

        uploadAbortRef.current?.abort();
        const controller = new AbortController();
        uploadAbortRef.current = controller;

        setUploadJob({
          fileName,
          fileSize,
          phase: 'parsing',
          processedBlocks: 0,
          totalBlocks: 0,
          validCount: 0,
          skippedCount: 0,
        });

        try {
          await parsePgnText(fileName, fileSize, result.content, controller);
        } finally {
          if (uploadAbortRef.current === controller) {
            uploadAbortRef.current = null;
          }
          setUploadJob(null);
        }
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (message.includes('No handler registered')) {
          fileInputRef.current?.click();
          return;
        }
        setUploadError({
          message: message || 'Could not open the selected PGN file.',
          samples: [],
        });
        setUploadJob(null);
        return;
      }
    }

    fileInputRef.current?.click();
  }, [parsePgnText]);

  const handleLoadPastedPgn = useCallback(async () => {
    const trimmed = pgnTextInput.trim();
    if (!trimmed) return;

    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    const byteSize = new Blob([trimmed]).size;
    setUploadError(null);
    setStatusNotice(null);
    setShowErrors(false);
    setUploadJob({
      fileName: 'Pasted PGN',
      fileSize: byteSize,
      phase: 'parsing',
      processedBlocks: 0,
      totalBlocks: 0,
      validCount: 0,
      skippedCount: 0,
    });

    await new Promise((resolve) => window.setTimeout(resolve, 0));
    try {
      await parsePgnText('Pasted PGN', byteSize, trimmed, controller);
    } catch (err) {
      setUploadError({
        message:
          err instanceof Error
            ? `Could not parse PGN text: ${err.message}`
            : 'Could not parse the pasted PGN text.',
        samples: [],
      });
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
      }
      setUploadJob(null);
    }
  }, [parsePgnText, pgnTextInput]);

  const handleLoadBuiltin = () => {
    const builtin = createBuiltinStoryDeck();
    saveStoredDeck(builtin);
    setDeck(builtin);
    setProgress((prev) => {
      const next = { ...prev, lastPuzzleIndex: 0 };
      savePuzzleProgress(next);
      return next;
    });
    setUploadError(null);
    setStatusNotice(`Loaded ${builtin.puzzles.length} built-in puzzles.`);
    chessAudio.play('start', {
      enabled: boardPrefs.soundEnabled,
      volume: boardPrefs.soundVolume,
      pack: boardPrefs.soundPack,
    });
  };

  const handleClearDeck = () => {
    clearStoredDeck();
    setDeck(null);
    setUploadError(null);
    setStatusNotice('Puzzle deck cleared.');
  };

  const handleResetProgress = () => {
    const fresh = resetPuzzleProgress();
    setProgress(fresh);
    setStatusNotice('Puzzle progress and streaks reset.');
  };

  const solvedCount = deck
    ? deck.puzzles.filter((p) => progress.statuses[p.id] === 'solved').length
    : 0;
  const isUploading = uploadJob !== null;

  return (
    <div
      className="flex h-full min-h-0 flex-col overflow-hidden"
      onDragOver={(e) => {
        if (!isUploading && Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => {
        if (!Array.from(e.dataTransfer.types).includes('Files')) return;
        e.preventDefault();
        setIsDraggingFile(false);
        if (isUploading) return;
        const file = e.dataTransfer.files?.[0];
        if (file) {
          setActiveSection('deck');
          void handlePgnFile(file);
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".pgn,.PGN,.txt,text/plain,application/x-chess-pgn"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handlePgnFile(file);
        }}
        className="hidden"
        aria-label="Upload PGN puzzle file"
      />

      <header className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-3">
        <div>
          <h1 className="font-serif text-xl font-semibold tracking-wide text-[var(--text-primary)]">
            Chess Settings
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Configure board appearance, Stockfish opponent behavior, and puzzle decks.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs" role="tablist" aria-label="Chess settings sections">
          {(
            [
              { id: 'board', label: 'Board & Audio' },
              { id: 'stockfish', label: 'Stockfish' },
              { id: 'deck', label: 'Puzzle Deck' },
            ] as const
          ).map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSection(tab.id)}
                className={`cursor-pointer border-b-2 pb-1.5 font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[var(--accent)] font-semibold text-[var(--accent)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto pt-5">
        {activeSection === 'board' && (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_280px]">
            <BoardCustomizationPanel prefs={boardPrefs} onUpdatePrefs={updateBoardPrefs} />

            <div className="space-y-2">
              <span className="block text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Live Preview
              </span>
              <div className="max-w-[280px]">
                <Chessboard
                  fen="r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3"
                  orientation="w"
                  interactive={false}
                  boardTheme={boardPrefs.boardTheme}
                  pieceSet={boardPrefs.pieceSet}
                  boardSize="compact"
                  coordPosition={boardPrefs.coordPosition}
                  frameStyle={boardPrefs.frameStyle}
                  showCoordinates={boardPrefs.showCoordinates}
                  showLegalMoves={boardPrefs.showLegalMoves}
                  showLastMove={boardPrefs.showLastMove}
                  lastMove={{ from: 'f1', to: 'c4' }}
                  onMoveAttempt={() => {}}
                />
              </div>
            </div>
          </div>
        )}

        {/* Stockfish Opponent Settings */}
        {activeSection === 'stockfish' && (
          <section aria-label="Stockfish opponent settings" className="space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-semibold text-[var(--text-primary)]">
              Stockfish Opponent
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Configure engine strength, playing style variety, side, clock, and evaluation bar for Vs. Stockfish.
            </p>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            {STOCKFISH_DIFFICULTIES[stockfishPrefs.difficulty].description}
          </span>
        </div>

        {/* Difficulty Grid */}
        <div className="space-y-2">
          <span className="block text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Difficulty
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(STOCKFISH_DIFFICULTIES) as StockfishDifficultyId[]).map((id) => {
              const cfg = STOCKFISH_DIFFICULTIES[id];
              const active = stockfishPrefs.difficulty === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateStockfishPrefs({ difficulty: id })}
                  aria-pressed={active}
                  className={`flex cursor-pointer flex-col items-start rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="text-xs font-semibold">{cfg.label}</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {cfg.eloLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Playing Style */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Playing Style
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              {STOCKFISH_STYLES.find((s) => s.id === stockfishPrefs.style)?.tagline}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {STOCKFISH_STYLES.map((st) => {
              const active = stockfishPrefs.style === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => updateStockfishPrefs({ style: st.id })}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Side, Time Control & Eval Bar */}
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Default Side
            </span>
            <div className="flex items-center gap-1.5" role="group" aria-label="Default side">
              {(
                [
                  { id: 'w', label: 'White' },
                  { id: 'random', label: 'Random' },
                  { id: 'b', label: 'Black' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateStockfishPrefs({ sideChoice: opt.id })}
                  aria-pressed={stockfishPrefs.sideChoice === opt.id}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs whitespace-nowrap ${
                    stockfishPrefs.sideChoice === opt.id
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Time Control
            </span>
            <div className="flex items-center gap-1.5" role="group" aria-label="Time control">
              {(
                [
                  { id: 'untimed', label: 'Untimed' },
                  { id: 'rapid10', label: '10+0' },
                  { id: 'blitz5', label: '5+3' },
                  { id: 'blitz3', label: '3+2' },
                ] as { id: TimeControlId; label: string }[]
              ).map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => updateStockfishPrefs({ timeControl: tc.id })}
                  aria-pressed={stockfishPrefs.timeControl === tc.id}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border px-3 py-1.5 font-mono text-xs tabular-nums whitespace-nowrap ${
                    stockfishPrefs.timeControl === tc.id
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {tc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Evaluation Bar
            </span>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { value: true, label: 'Shown' },
                  { value: false, label: 'Hidden' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => updateStockfishPrefs({ showEvalBar: opt.value })}
                  aria-pressed={stockfishPrefs.showEvalBar === opt.value}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs whitespace-nowrap ${
                    stockfishPrefs.showEvalBar === opt.value
                      ? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        </section>
        )}

        {/* Puzzle Deck Management */}
        {activeSection === 'deck' && (
          <section aria-label="Puzzle deck management" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-base font-semibold text-[var(--text-primary)]">
              Puzzle Deck & PGN Import
            </h2>
            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
              {deck
                ? `Active: ${deck.fileName} · ${solvedCount}/${deck.puzzles.length} solved · Streak ${progress.currentStreak} (Best ${progress.bestStreak})`
                : 'No puzzle deck currently loaded.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button size="sm" variant="secondary" onClick={handleLoadBuiltin}>
              <span>Load Built-in Puzzles</span>
            </Button>
            <Button size="sm" variant="ghost" onClick={handleResetProgress}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Progress</span>
            </Button>
            {deck && (
              <Button size="sm" variant="ghost" onClick={handleClearDeck}>
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Deck</span>
              </Button>
            )}
          </div>
        </div>

        {statusNotice && (
          <p role="status" className="text-xs font-medium text-[var(--status-success)]">
            {statusNotice}
          </p>
        )}

        {uploadJob && (
          <div
            role="status"
            aria-live="polite"
            className="space-y-2 border-b border-[var(--border-hairline)] pb-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[var(--text-primary)]">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--accent)] motion-reduce:animate-none" />
                <span className="font-medium">{uploadJob.fileName}</span>
                <span className="font-mono text-[var(--text-muted)] tabular-nums">
                  ({formatBytes(uploadJob.fileSize)})
                </span>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                  {uploadJob.phase === 'reading'
                    ? 'Reading file...'
                    : `${uploadJob.processedBlocks.toLocaleString()} / ${uploadJob.totalBlocks.toLocaleString()} entries · ${uploadJob.validCount.toLocaleString()} valid`}
                </span>
                <button
                  type="button"
                  onClick={() => uploadAbortRef.current?.abort()}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            </div>
            <progress
              value={uploadJob.totalBlocks > 0 ? uploadJob.processedBlocks : undefined}
              max={uploadJob.totalBlocks > 0 ? uploadJob.totalBlocks : undefined}
              className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)] [&::-moz-progress-bar]:bg-[var(--accent)] [&::-webkit-progress-bar]:bg-[var(--bg-subtle)] [&::-webkit-progress-value]:bg-[var(--accent)]"
            />
          </div>
        )}

        {uploadError && (
          <div role="alert" className="space-y-2 border-b border-[var(--status-danger)] pb-4">
            <div className="flex items-center gap-2 text-sm text-[var(--status-danger)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{uploadError.message}</span>
            </div>
            {uploadError.samples.length > 0 && (
              <ul className="max-h-40 space-y-1 overflow-y-auto pl-6 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                {uploadError.samples.map((err) => (
                  <li key={`${err.entryNumber}-${err.reason}`}>
                    Entry #{err.entryNumber} ({err.label}): {err.detail}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="">
          {/* File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isUploading) setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              if (isUploading) return;
              const file = e.dataTransfer.files?.[0];
              if (file) void handlePgnFile(file);
            }}
            className={`flex flex-col items-center justify-center rounded-[var(--radius-md)] border border-dashed px-6 py-10 text-center ${
              isDraggingFile
                ? 'border-[var(--accent)] bg-[var(--bg-hover)]'
                : 'border-[var(--border-dashed)] bg-transparent'
            }`}
          >
            <h3 className="font-serif text-base font-semibold text-[var(--text-primary)]">
              Upload a FEN-Tagged PGN File
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
              Drop or browse a <code className="font-mono">.pgn</code> file containing tactical puzzles with{' '}
              <code className="font-mono">[FEN &quot;...&quot;]</code> headers.
            </p>
            <div className="mt-5">
              <Button
                size="sm"
                variant="primary"
                disabled={isUploading}
                onClick={() => void handleOpenFilePicker()}
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{isUploading ? 'Parsing PGN...' : 'Choose .pgn File'}</span>
              </Button>
            </div>
          </div>

          {/* Paste PGN */}
          <div className="space-y-3 mt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor="chess-settings-pgn-input"
                className="font-serif text-base font-semibold text-[var(--text-primary)]"
              >
                Paste PGN Text
              </label>
              <span className="text-xs text-[var(--text-muted)]">
                Requires <code className="font-mono">[FEN &quot;...&quot;]</code> header
              </span>
            </div>
            <textarea
              id="chess-settings-pgn-input"
              rows={5}
              value={pgnTextInput}
              disabled={isUploading}
              onChange={(e) => setPgnTextInput(e.target.value)}
              placeholder={`[Event "Back Rank Mate"]\n[FEN "3r2k1/5ppp/3Rp3/8/8/8/1P3PPP/2R3K1 b - - 0 34"]\n\n34... Rxd6 35. Rc8+ Rd8 36. Rxd8# *`}
              className="w-full resize-y rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:opacity-60"
            />
            <div className="flex justify-end gap-2">
              {pgnTextInput.length > 0 && (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setPgnTextInput('')}
                  className="cursor-pointer px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Clear
                </button>
              )}
              <Button
                size="sm"
                variant="primary"
                disabled={isUploading || pgnTextInput.trim().length === 0}
                onClick={() => void handleLoadPastedPgn()}
              >
                <span>{isUploading ? 'Parsing...' : 'Load PGN Text'}</span>
              </Button>
            </div>
          </div>
        </div>

        {deck && (deck.skippedCount > 0 || deck.persistedSubset) && (
          <div className="space-y-2 text-xs text-[var(--text-muted)]">
            <div className="flex flex-wrap items-center gap-3">
              {deck.skippedCount > 0 && (
                <span>
                  Skipped {deck.skippedCount.toLocaleString()} entries with errors.
                </span>
              )}
              {deck.errorSamples && deck.errorSamples.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowErrors((prev) => !prev)}
                  className="cursor-pointer font-medium text-[var(--accent)] hover:underline"
                >
                  {showErrors ? 'Hide errors' : 'View errors'}
                </button>
              )}
            </div>
            {deck.persistedSubset && (
              <p>
                Large deck loaded in memory ({deck.puzzles.length.toLocaleString()} puzzles); the first 500 are cached for reload.
              </p>
            )}
            {showErrors && deck.errorSamples && deck.errorSamples.length > 0 && (
              <ul className="max-h-36 space-y-1 overflow-y-auto border-t border-[var(--border-hairline)] pt-2 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                {deck.errorSamples.map((err) => (
                  <li key={`${err.entryNumber}-${err.reason}`}>
                    #{err.entryNumber} ({err.label}): {err.detail}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
          </section>
        )}
      </div>
    </div>
  );
}
