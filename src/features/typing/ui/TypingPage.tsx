import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { Button, DataTable, type DataTableColumn } from '../../../shared/ui';
import { calculateAccuracy, calculateTypingResults, isAllowedTypingKey } from '../services/metrics';
import {
  appendTypingHistory,
  clearTypingHistory,
  loadPreferredDuration,
  loadPreferredWordMode,
  loadTypingHistory,
  savePreferredDuration,
  savePreferredWordMode,
} from '../services/typingStorage';
import { generateWords } from '../services/words';
import type {
  TypingDurationMs,
  TypingHistoryReplay,
  TypingPhase,
  TypingResults,
  TypingSessionRecord,
  TypingWordMode,
} from '../types';

const DURATION_OPTIONS: { value: TypingDurationMs; label: string }[] = [
  { value: 15000, label: '15s' },
  { value: 30000, label: '30s' },
  { value: 60000, label: '60s' },
];

const WORD_MODE_OPTIONS: { value: TypingWordMode; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'code42', label: '42 & Code' },
];

const WORDS_PER_CHUNK = 30;

function formatTimerClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TypingPage() {
  const [durationMs, setDurationMs] = useState<TypingDurationMs>(() => loadPreferredDuration());
  const [wordMode, setWordMode] = useState<TypingWordMode>(() => loadPreferredWordMode());
  const [countdownMs, setCountdownMs] = useState<number>(() => loadPreferredDuration());
  const [phase, setPhase] = useState<TypingPhase>('idle');
  const [focused, setFocused] = useState(false);

  const [wordChunk, setWordChunk] = useState<string>(() => `${generateWords(WORDS_PER_CHUNK, loadPreferredWordMode())} `);
  const [totalExpected, setTotalExpected] = useState<string>('');
  const [typedChunk, setTypedChunk] = useState<string>('');
  const [totalTyped, setTotalTyped] = useState<string>('');

  const [results, setResults] = useState<TypingResults | null>(null);
  const [replay, setReplay] = useState<TypingHistoryReplay | null>(null);
  const [historyLog, setHistoryLog] = useState<TypingSessionRecord[]>(() => loadTypingHistory());
  const [copied, setCopied] = useState(false);

  const promptRef = useRef<HTMLDivElement>(null);
  const completionGuardRef = useRef(false);

  useEffect(() => {
    setTotalExpected((prev) => (prev ? prev : wordChunk));
  }, [wordChunk]);

  const resetTest = useCallback(
    (nextDuration: TypingDurationMs = durationMs, nextMode: TypingWordMode = wordMode, keepFocus = false) => {
      const freshChunk = `${generateWords(WORDS_PER_CHUNK, nextMode)} `;
      completionGuardRef.current = false;
      setPhase('idle');
      setCountdownMs(nextDuration);
      setWordChunk(freshChunk);
      setTotalExpected(freshChunk);
      setTypedChunk('');
      setTotalTyped('');
      setResults(null);
      setReplay(null);
      setCopied(false);
      if (keepFocus) {
        window.requestAnimationFrame(() => promptRef.current?.focus());
      }
    },
    [durationMs, wordMode],
  );

  useEffect(() => {
    if (phase !== 'typing') return;
    const id = window.setInterval(() => {
      setCountdownMs((prev) => (prev <= 1000 ? 0 : prev - 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'typing' || countdownMs > 0 || completionGuardRef.current) return;
    completionGuardRef.current = true;

    const computed = calculateTypingResults(totalExpected, totalTyped, durationMs);
    setResults(computed);
    setReplay({
      wordHistory: totalExpected,
      typedHistory: totalTyped,
    });
    setPhase('finished');

    if (totalTyped.length > 0) {
      const entry: TypingSessionRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        completedAt: Date.now(),
        durationMs,
        wordMode,
        wpm: computed.wpm,
        cpm: computed.cpm,
        accuracy: Math.round(computed.accuracy),
        error: Math.round(computed.error),
        totalChars: computed.totalChars,
      };
      setHistoryLog(appendTypingHistory(entry));
    }
  }, [countdownMs, durationMs, phase, totalExpected, totalTyped, wordMode]);

  useEffect(() => {
    if (phase !== 'typing') return;
    if (wordChunk.length > 0 && typedChunk.length >= wordChunk.length) {
      const nextChunk = `${generateWords(WORDS_PER_CHUNK, wordMode)} `;
      setWordChunk(nextChunk);
      setTotalExpected((prev) => prev + nextChunk);
      setTypedChunk('');
    }
  }, [phase, typedChunk.length, wordChunk.length, wordMode]);

  const handleSelectDuration = (next: TypingDurationMs) => {
    setDurationMs(next);
    savePreferredDuration(next);
    resetTest(next, wordMode, false);
  };

  const handleSelectWordMode = (next: TypingWordMode) => {
    setWordMode(next);
    savePreferredWordMode(next);
    resetTest(durationMs, next, false);
  };

  const handlePromptKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (phase === 'finished') return;

    if (e.key === 'Tab') {
      e.preventDefault();
      resetTest(durationMs, wordMode, true);
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      promptRef.current?.blur();
      return;
    }

    if (e.key === 'Backspace' && (e.ctrlKey || e.altKey)) {
      e.preventDefault();
      if (typedChunk.length === 0) return;
      const trimmed = typedChunk.replace(/\s+$/, '');
      const lastSpace = trimmed.lastIndexOf(' ');
      const cutCount = lastSpace >= 0 ? typedChunk.length - (lastSpace + 1) : typedChunk.length;
      setTypedChunk((prev) => prev.slice(0, prev.length - cutCount));
      setTotalTyped((prev) => prev.slice(0, prev.length - cutCount));
      return;
    }

    if (!isAllowedTypingKey(e.key, e.code, e.ctrlKey, e.metaKey, e.altKey)) {
      return;
    }

    e.preventDefault();

    if (e.key === 'Backspace') {
      if (typedChunk.length > 0) {
        setTypedChunk((prev) => prev.slice(0, -1));
        setTotalTyped((prev) => prev.slice(0, -1));
      }
      return;
    }

    if (phase === 'idle') {
      setPhase('typing');
    }
    setTypedChunk((prev) => prev + e.key);
    setTotalTyped((prev) => prev + e.key);
  };

  const handleCopyTypedHistory = async () => {
    if (!replay?.typedHistory) return;
    try {
      await navigator.clipboard.writeText(replay.typedHistory);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleClearHistory = () => {
    clearTypingHistory();
    setHistoryLog([]);
  };

  const liveMetrics = useMemo(() => {
    const elapsedMs = Math.max(1000, durationMs - countdownMs);
    if (totalTyped.length === 0) {
      return { wpm: 0, accuracy: 100, errors: 0, chars: 0 };
    }
    const { accuracy, incorrectChars } = calculateAccuracy(totalExpected, totalTyped);
    const computed = calculateTypingResults(totalExpected, totalTyped, elapsedMs);
    return {
      wpm: computed.wpm,
      accuracy: Math.round(accuracy),
      errors: incorrectChars,
      chars: totalTyped.length,
    };
  }, [countdownMs, durationMs, totalExpected, totalTyped]);

  const historyColumns: DataTableColumn<TypingSessionRecord>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (row) => (
        <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
          {new Date(row.completedAt).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      ),
    },
    {
      key: 'mode',
      header: 'Mode',
      render: (row) => (
        <span className="text-xs text-[var(--text-secondary)]">
          {row.wordMode === 'code42' ? '42 & Code' : 'Standard'}
        </span>
      ),
    },
    {
      key: 'duration',
      header: 'Time',
      align: 'right',
      render: (row) => <span>{row.durationMs / 1000}s</span>,
    },
    {
      key: 'wpm',
      header: 'WPM',
      align: 'right',
      render: (row) => <span className="font-semibold text-[var(--accent)]">{row.wpm}</span>,
    },
    {
      key: 'cpm',
      header: 'CPM',
      align: 'right',
      render: (row) => <span>{row.cpm}</span>,
    },
    {
      key: 'accuracy',
      header: 'Accuracy',
      align: 'right',
      render: (row) => <span>{row.accuracy}%</span>,
    },
    {
      key: 'chars',
      header: 'Chars',
      align: 'right',
      render: (row) => <span>{row.totalChars}</span>,
    },
  ];

  const promptChars = useMemo(() => wordChunk.split(''), [wordChunk]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-hidden">
      {/* Minimal Header & Controls */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-3">
        <div className="flex flex-wrap items-center gap-5">
          <h1 className="font-serif text-xl font-semibold tracking-wide text-[var(--text-primary)]">
            Typing
          </h1>

          <div className="flex items-center gap-3 font-mono text-xs" role="group" aria-label="Duration">
            {DURATION_OPTIONS.map((opt) => {
              const active = durationMs === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectDuration(opt.value)}
                  className={`cursor-pointer px-1.5 py-0.5 tabular-nums ${
                    active
                      ? 'border-b-2 border-[var(--accent)] font-semibold text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <span aria-hidden="true" className="h-3.5 w-px bg-[var(--border-hairline)]" />

          <div className="flex items-center gap-3 text-xs" role="group" aria-label="Word set">
            {WORD_MODE_OPTIONS.map((opt) => {
              const active = wordMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectWordMode(opt.value)}
                  className={`cursor-pointer px-1.5 py-0.5 ${
                    active
                      ? 'border-b-2 border-[var(--accent)] font-semibold text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="font-mono text-lg font-semibold text-[var(--accent)] tabular-nums">
            {formatTimerClock(countdownMs)}
          </span>
          <button
            type="button"
            onClick={() => resetTest(durationMs, wordMode, true)}
            aria-label="Restart typing test"
            className="inline-flex cursor-pointer items-center gap-1.5 px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restart</span>
          </button>
        </div>
      </div>

      {/* Main Open Typing Area or Results */}
      {phase !== 'finished' ? (
        <section className="shrink-0 space-y-3 py-2">
          {/* Quiet single-line status / live stats */}
          <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-[var(--text-muted)] tabular-nums">
            <div className="flex items-center gap-5">
              <span>
                WPM <strong className="font-semibold text-[var(--text-primary)]">{liveMetrics.wpm}</strong>
              </span>
              <span>
                ACC <strong className="font-semibold text-[var(--text-primary)]">{liveMetrics.accuracy}%</strong>
              </span>
              <span>
                ERR <strong className="font-semibold text-[var(--status-danger)]">{liveMetrics.errors}</strong>
              </span>
              <span>
                CHARS <strong className="font-semibold text-[var(--text-primary)]">{liveMetrics.chars}</strong>
              </span>
            </div>
            <span>
              {focused
                ? phase === 'typing'
                  ? 'Tab to restart'
                  : 'Start typing...'
                : 'Click words to focus'}
            </span>
          </div>

          {/* Open, un-boxed Typest word flow */}
          <div
            ref={promptRef}
            tabIndex={0}
            role="textbox"
            aria-label="Typing prompt. Click and type the text below."
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={handlePromptKeyDown}
            onClick={() => promptRef.current?.focus()}
            className="min-h-[128px] max-h-[210px] cursor-text overflow-y-auto py-2 font-mono text-xl leading-[1.85] tracking-wide break-words select-none focus:outline-none lg:text-2xl"
          >
            {promptChars.map((expectedChar, idx) => {
              const isTyped = idx < typedChunk.length;
              const isCurrent = idx === typedChunk.length;
              const isCorrect = isTyped && typedChunk[idx] === expectedChar;
              const isError = isTyped && typedChunk[idx] !== expectedChar;

              let cls = 'text-[var(--text-muted)]';
              if (isCorrect) {
                cls = 'text-[var(--text-primary)]';
              } else if (isError) {
                cls =
                  expectedChar === ' '
                    ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] underline'
                    : 'text-[var(--status-danger)]';
              }

              if (isCurrent && focused) {
                cls += ' border-l-2 border-[var(--accent)] -ml-[2px] pl-[1px] text-[var(--text-primary)]';
              }

              return (
                <span key={idx} className={cls}>
                  {expectedChar}
                </span>
              );
            })}
          </div>
        </section>
      ) : (
        results &&
        replay && (
          <section className="shrink-0 space-y-4 py-1">
            {/* Clean Open Results Strip */}
            <div className="grid grid-cols-2 gap-4 border-b border-[var(--border-hairline)] pb-4 sm:grid-cols-6">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  WPM
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-[var(--accent)] tabular-nums">
                  {results.wpm}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  CPM
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums">
                  {results.cpm}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Accuracy
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums">
                  {Math.round(results.accuracy)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Error
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-[var(--status-danger)] tabular-nums">
                  {Math.round(results.error)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Chars
                </div>
                <div className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                  {results.correctChars}/{results.incorrectChars}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Time
                </div>
                <div className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                  {durationMs / 1000}s
                </div>
              </div>
            </div>

            {/* Open Watch History Replay */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-serif text-base font-semibold text-[var(--text-primary)]">
                  Watch History
                </h2>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => void handleCopyTypedHistory()}>
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => resetTest(durationMs, wordMode, true)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Try Again</span>
                  </Button>
                </div>
              </div>

              {replay.typedHistory.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No characters typed before timer ended.</p>
              ) : (
                <div className="max-h-[112px] overflow-y-auto font-mono text-sm leading-relaxed break-words">
                  {replay.typedHistory.split('').map((typedChar, idx) => {
                    const expectedChar = replay.wordHistory[idx] ?? '';
                    const ok = expectedChar === typedChar;
                    return (
                      <span
                        key={idx}
                        className={
                          ok
                            ? 'text-[var(--text-primary)]'
                            : expectedChar === ' '
                              ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] underline'
                              : 'text-[var(--status-danger)]'
                        }
                      >
                        {expectedChar || typedChar}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )
      )}

      {/* Flat Borderless History Table */}
      <section className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden pt-1">
        <div className="flex shrink-0 items-center justify-between">
          <h2 className="font-serif text-sm font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            Recent Sessions
          </h2>
          {historyLog.length > 0 && (
            <button
              type="button"
              onClick={handleClearHistory}
              className="cursor-pointer text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Clear
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <DataTable
            columns={historyColumns}
            rows={historyLog}
            rowKey={(row) => row.id}
            emptyMessage="Complete a test above to log your WPM and accuracy."
          />
        </div>
      </section>
    </div>
  );
}
