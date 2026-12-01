import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import {
	AlertCircle,
	ArrowLeftRight,
	CheckCircle2,
	ChevronLeft,
	ChevronRight,
	Eye,
	Lightbulb,
	Loader2,
	RotateCcw,
	SlidersHorizontal,
	Upload,
	X,
} from 'lucide-react';
import { Button } from '../../../shared/ui';
import { parseFenPgnPuzzlesAsync } from '../services/pgnParser';
import {
	BOARD_THEMES,
	PIECE_SET_OPTIONS,
	clearStoredDeck,
	loadBoardPreferences,
	loadPuzzleProgress,
	loadStoredDeck,
	resetPuzzleProgress,
	saveBoardPreferences,
	savePuzzleProgress,
	saveStoredDeck,
} from '../services/puzzleStorage';
import type {
	BoardThemeId,
	ChessBoardPreferences,
	ChessDeckStorage,
	ChessPuzzle,
	PgnErrorDetail,
	PieceSetId,
	PuzzleProgressState,
} from '../types';
import { ChessPieceSvg } from './ChessPieceSvg';
import { Chessboard } from './Chessboard';

type BoardFeedbackKind = 'idle' | 'opponent' | 'wrong' | 'solved' | 'revealed';

interface BoardFeedback {
	kind: BoardFeedbackKind;
	message: string;
}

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

const BOARD_THEME_LIST = Object.values(BOARD_THEMES);
const INDEX_PAGE_SIZE = 100;

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ChessPuzzlesPage() {
	const [deck, setDeck] = useState<ChessDeckStorage | null>(() => loadStoredDeck());
	const [progress, setProgress] = useState<PuzzleProgressState>(() => loadPuzzleProgress());
	const [boardPrefs, setBoardPrefs] = useState<ChessBoardPreferences>(() => loadBoardPreferences());
	const [showCustomize, setShowCustomize] = useState<boolean>(false);
	const [showErrors, setShowErrors] = useState<boolean>(false);

	const [puzzleIndex, setPuzzleIndex] = useState<number>(() => {
		const storedDeck = loadStoredDeck();
		const storedProgress = loadPuzzleProgress();
		if (!storedDeck || storedDeck.puzzles.length === 0) return 0;
		return Math.min(Math.max(0, storedProgress.lastPuzzleIndex), storedDeck.puzzles.length - 1);
	});

	const activePuzzle: ChessPuzzle | null = deck?.puzzles[puzzleIndex] ?? null;

	const [displayFen, setDisplayFen] = useState<string>(() => activePuzzle?.fen ?? '8/8/8/8/8/8/8/8 w - - 0 1');
	const [solutionStep, setSolutionStep] = useState<number>(0);
	const [orientation, setOrientation] = useState<Color>(() => activePuzzle?.solverColor ?? 'w');
	const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
	const [hintTier, setHintTier] = useState<0 | 1 | 2>(0);
	const [wrongSquare, setWrongSquare] = useState<Square | null>(null);
	const [assistedThisAttempt, setAssistedThisAttempt] = useState<boolean>(false);
	const [feedback, setFeedback] = useState<BoardFeedback>({
		kind: 'idle',
		message: 'Find the best move.',
	});

	const [uploadJob, setUploadJob] = useState<UploadJobState | null>(null);
	const [uploadError, setUploadError] = useState<UploadErrorReport | null>(null);
	const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);

	const fileInputRef = useRef<HTMLInputElement>(null);
	const uploadAbortRef = useRef<AbortController | null>(null);
	const replyTimeoutRef = useRef<number | null>(null);
	const wrongTimeoutRef = useRef<number | null>(null);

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
			uploadAbortRef.current?.abort();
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
					const board = new Chess(puzzle.fen);
					try {
						const applied = board.move({
							from: setup.from,
							to: setup.to,
							promotion: setup.promotion,
						});
						setDisplayFen(board.fen());
						setLastMove({ from: applied.from, to: applied.to });
						setFeedback({
							kind: 'idle',
							message: `Opponent played ${applied.san}. Find the best move.`,
						});
					} catch {
						setFeedback({
							kind: 'idle',
							message: 'Find the best move.',
						});
					}
				}, 280);
			} else {
				setFeedback({
					kind: 'idle',
					message: 'Find the best move.',
				});
			}
		},
		[clearPendingTimers],
	);

	// Sync board when switching puzzle index or loading a new deck
	useEffect(() => {
		if (activePuzzle) {
			initializePuzzleState(activePuzzle);
		}
	}, [activePuzzle, initializePuzzleState]);

	const updateProgress = useCallback((updater: (prev: PuzzleProgressState) => PuzzleProgressState) => {
		setProgress((prev) => {
			const next = updater(prev);
			savePuzzleProgress(next);
			return next;
		});
	}, []);

	const updateBoardPrefs = useCallback((patch: Partial<ChessBoardPreferences>) => {
		setBoardPrefs((prev) => {
			const next = { ...prev, ...patch };
			saveBoardPreferences(next);
			return next;
		});
	}, []);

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

	const handleCancelUpload = () => {
		uploadAbortRef.current?.abort();
	};

	const handlePgnFile = useCallback(
		async (file: File) => {
			uploadAbortRef.current?.abort();
			const controller = new AbortController();
			uploadAbortRef.current = controller;

			setUploadError(null);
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

			// Yield a tick so the loader paints immediately even before reading a large file
			await new Promise((resolve) => window.setTimeout(resolve, 0));
			if (controller.signal.aborted) {
				setUploadJob(null);
				return;
			}

			try {
				const text = await file.text();
				if (controller.signal.aborted) {
					setUploadJob(null);
					return;
				}

				const parsed = await parseFenPgnPuzzlesAsync(text, {
					signal: controller.signal,
					onProgress: (p) => {
						setUploadJob({
							fileName: file.name,
							fileSize: file.size,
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

				const skippedCount = parsed.skippedNoFen + parsed.skippedInvalidFen + parsed.skippedNoMoves;

				const baseDeck: ChessDeckStorage = {
					fileName: file.name,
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
				setPuzzleIndex(0);
				updateProgress((prev) => ({
					...prev,
					lastPuzzleIndex: 0,
				}));
			} catch {
				setUploadError({
					message: 'Could not read or parse the selected PGN file.',
					samples: [],
				});
			} finally {
				if (uploadAbortRef.current === controller) {
					uploadAbortRef.current = null;
				}
				setUploadJob(null);
			}
		},
		[updateProgress],
	);

	const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		e.target.value = '';
		if (file) {
			void handlePgnFile(file);
		}
	};

	const handleClearDeck = () => {
		clearPendingTimers();
		clearStoredDeck();
		setDeck(null);
		setPuzzleIndex(0);
		setUploadError(null);
		setShowErrors(false);
	};

	const handleResetProgress = () => {
		const fresh = resetPuzzleProgress();
		setProgress(fresh);
	};

	const handleMoveAttempt = useCallback(
		(from: Square, to: Square, promotion?: PieceSymbol) => {
			if (!activePuzzle) return;
			if (feedback.kind === 'opponent' || feedback.kind === 'solved' || feedback.kind === 'revealed') {
				return;
			}

			const expected = activePuzzle.solution[solutionStep];
			if (!expected) return;

			const board = new Chess(displayFen);
			let played;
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
				solutionStep === activePuzzle.solution.length - 1 && expected.san.endsWith('#') && board.isCheckmate();

			if (!matchesExpected && !isAlternateImmediateMate) {
				setWrongSquare(to);
				setAssistedThisAttempt(true);
				setFeedback({
					kind: 'wrong',
					message: `${played.san} is incorrect — try again or use a hint.`,
				});

				updateProgress((prev) => ({
					...prev,
					currentStreak: 0,
					statuses:
						prev.statuses[activePuzzle.id] === 'solved' ? prev.statuses : { ...prev.statuses, [activePuzzle.id]: 'failed' },
				}));

				if (wrongTimeoutRef.current !== null) {
					window.clearTimeout(wrongTimeoutRef.current);
				}
				wrongTimeoutRef.current = window.setTimeout(() => {
					setWrongSquare(null);
				}, 650);
				return;
			}

			// Move is correct
			setWrongSquare(null);
			setHintTier(0);
			setDisplayFen(board.fen());
			setLastMove({ from: played.from, to: played.to });

			const nextStep = solutionStep + 1;

			if (nextStep >= activePuzzle.solution.length || isAlternateImmediateMate) {
				setSolutionStep(activePuzzle.solution.length);
				const cleanSolve = !assistedThisAttempt;
				setFeedback({
					kind: 'solved',
					message: cleanSolve ? 'Puzzle solved cleanly.' : 'Puzzle solved.',
				});

				updateProgress((prev) => {
					const alreadySolved = prev.statuses[activePuzzle.id] === 'solved';
					const nextStreak = !alreadySolved && cleanSolve ? prev.currentStreak + 1 : prev.currentStreak;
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

			// Schedule opponent's automatic reply
			const replyMove = activePuzzle.solution[nextStep];
			setSolutionStep(nextStep);
			setFeedback({
				kind: 'opponent',
				message: `Played ${played.san}. Waiting for reply...`,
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
						const cleanSolve = !assistedThisAttempt;
						setFeedback({
							kind: 'solved',
							message: cleanSolve ? 'Puzzle solved cleanly.' : 'Puzzle solved.',
						});
						updateProgress((prev) => {
							const alreadySolved = prev.statuses[activePuzzle.id] === 'solved';
							const nextStreak = !alreadySolved && cleanSolve ? prev.currentStreak + 1 : prev.currentStreak;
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
						setFeedback({
							kind: 'idle',
							message: `Opponent played ${appliedReply.san}. Your move.`,
						});
					}
				} catch {
					setFeedback({
						kind: 'revealed',
						message: 'Solution line completed.',
					});
				}
			}, 320);
		},
		[activePuzzle, assistedThisAttempt, displayFen, feedback.kind, solutionStep, updateProgress],
	);

	const handleHint = () => {
		if (!activePuzzle) return;
		if (feedback.kind === 'solved' || feedback.kind === 'revealed' || feedback.kind === 'opponent') {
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
					? `Hint: look at the piece on ${nextExpected.from}.`
					: `Hint: move ${nextExpected.from} to ${nextExpected.to}.`,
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
			message: `Solution: ${activePuzzle.solution.map((m) => m.san).join(' ')}`,
		});

		updateProgress((prev) => ({
			...prev,
			currentStreak: 0,
			statuses: prev.statuses[activePuzzle.id] === 'solved' ? prev.statuses : { ...prev.statuses, [activePuzzle.id]: 'failed' },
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

	const solvedInDeck = useMemo(() => {
		if (!deck) return 0;
		let count = 0;
		for (const p of deck.puzzles) {
			if (progress.statuses[p.id] === 'solved') count++;
		}
		return count;
	}, [deck, progress.statuses]);

	const hintHighlight = useMemo(() => {
		if (!activePuzzle || hintTier === 0) return null;
		const expected = activePuzzle.solution[solutionStep];
		if (!expected) return null;
		return hintTier === 1 ? { from: expected.from } : { from: expected.from, to: expected.to };
	}, [activePuzzle, hintTier, solutionStep]);

	const solverSideLabel = activePuzzle?.solverColor === 'b' ? 'Black to move' : 'White to move';
	const boardInteractive =
		Boolean(activePuzzle) && feedback.kind !== 'opponent' && feedback.kind !== 'solved' && feedback.kind !== 'revealed';

	const visibleMoveTokens = useMemo(() => {
		if (!activePuzzle) return [];
		const showAll = feedback.kind === 'solved' || feedback.kind === 'revealed';
		const limit = showAll ? activePuzzle.solution.length : solutionStep;
		return activePuzzle.solution.slice(0, limit);
	}, [activePuzzle, feedback.kind, solutionStep]);

	// Paginated window for huge decks so 5,000+ puzzles never slow down rendering
	const [indexPage, setIndexPage] = useState<number>(0);
	const totalIndexPages = deck ? Math.max(1, Math.ceil(deck.puzzles.length / INDEX_PAGE_SIZE)) : 1;

	useEffect(() => {
		setIndexPage(Math.floor(puzzleIndex / INDEX_PAGE_SIZE));
	}, [puzzleIndex]);

	const pagedPuzzles = useMemo(() => {
		if (!deck) return [];
		const start = indexPage * INDEX_PAGE_SIZE;
		return deck.puzzles.slice(start, start + INDEX_PAGE_SIZE).map((puzzle, offset) => ({
			puzzle,
			idx: start + offset,
		}));
	}, [deck, indexPage]);

	const isUploading = uploadJob !== null;

	return (
		<div className="mx-auto max-w-5xl space-y-8 pb-10">
			<input
				ref={fileInputRef}
				type="file"
				accept=".pgn,text/plain"
				onChange={handleFileInputChange}
				className="sr-only"
				aria-label="Upload PGN puzzle file"
			/>

			{/* Minimal Flat Header */}
			<div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
				<div className="flex flex-wrap items-baseline gap-4">
					<h1 className="font-serif text-xl font-semibold tracking-wide text-[var(--text-primary)]">Chess Puzzles</h1>

					{deck && (
						<div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--text-secondary)] tabular-nums">
							<span className="max-w-[200px] truncate font-medium text-[var(--text-primary)]">{deck.fileName}</span>
							<span aria-hidden="true">·</span>
							<span>
								Solved{' '}
								<strong className="font-mono font-semibold text-[var(--text-primary)]">
									{solvedInDeck}/{deck.puzzles.length}
								</strong>
							</span>
							<span aria-hidden="true">·</span>
							<span>
								Streak <strong className="font-mono font-semibold text-[var(--accent)]">{progress.currentStreak}</strong>
							</span>
							<span aria-hidden="true">·</span>
							<span>
								Best <strong className="font-mono font-semibold text-[var(--text-primary)]">{progress.bestStreak}</strong>
							</span>
						</div>
					)}
				</div>

				<div className="flex items-center gap-2.5">
					{deck && !isUploading && (
						<button
							type="button"
							onClick={handleClearDeck}
							className="cursor-pointer px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
						>
							Clear Deck
						</button>
					)}
					<Button
						size="sm"
						variant={showCustomize ? 'primary' : 'ghost'}
						onClick={() => setShowCustomize((prev) => !prev)}
						aria-expanded={showCustomize}
					>
						<SlidersHorizontal className="h-3.5 w-3.5" />
						<span>Customize</span>
					</Button>
					<Button size="sm" variant="secondary" disabled={isUploading} onClick={() => fileInputRef.current?.click()}>
						{isUploading ? (
							<Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
						) : (
							<Upload className="h-3.5 w-3.5" />
						)}
						<span>{isUploading ? 'Loading...' : 'Upload PGN'}</span>
					</Button>
				</div>
			</div>

			{/* Async File Upload & Parse Loader */}
			{uploadJob && (
				<section
					role="status"
					aria-live="polite"
					aria-label="Loading PGN file"
					className="space-y-2.5 border-b border-[var(--border-hairline)] pb-4"
				>
					<div className="flex flex-wrap items-center justify-between gap-3 text-xs">
						<div className="flex items-center gap-2 text-[var(--text-primary)]">
							<Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--accent)] motion-reduce:animate-none" />
							<span className="font-medium">{uploadJob.fileName}</span>
							<span className="font-mono text-[var(--text-muted)] tabular-nums">({formatBytes(uploadJob.fileSize)})</span>
						</div>

						<div className="flex items-center gap-4">
							<span className="font-mono text-[var(--text-secondary)] tabular-nums">
								{uploadJob.phase === 'reading'
									? 'Reading file...'
									: `${uploadJob.processedBlocks.toLocaleString()} / ${uploadJob.totalBlocks.toLocaleString()} entries · ${uploadJob.validCount.toLocaleString()} valid · ${uploadJob.skippedCount.toLocaleString()} errors`}
							</span>
							<button
								type="button"
								onClick={handleCancelUpload}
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
				</section>
			)}

			{/* Inline Flat Customization Strip */}
			{showCustomize && (
				<section
					aria-label="Board and piece customization"
					className="flex flex-wrap items-center gap-x-8 gap-y-4 border-b border-[var(--border-hairline)] pb-5"
				>
					{/* Board Themes */}
					<div className="flex flex-wrap items-center gap-2.5">
						<span className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">Board</span>
						<div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Board theme">
							{BOARD_THEME_LIST.map((themeItem) => {
								const active = boardPrefs.boardTheme === themeItem.id;
								return (
									<button
										key={themeItem.id}
										type="button"
										onClick={() => updateBoardPrefs({ boardTheme: themeItem.id as BoardThemeId })}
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

					{/* Piece Sets */}
					<div className="flex flex-wrap items-center gap-2.5">
						<span className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">Pieces</span>
						<div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Piece style">
							{PIECE_SET_OPTIONS.map((opt) => {
								const active = boardPrefs.pieceSet === opt.id;
								return (
									<button
										key={opt.id}
										type="button"
										onClick={() => updateBoardPrefs({ pieceSet: opt.id as PieceSetId })}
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

					{/* Board Display Toggles */}
					<div className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							aria-pressed={boardPrefs.showCoordinates}
							onClick={() => updateBoardPrefs({ showCoordinates: !boardPrefs.showCoordinates })}
							className={`cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
								boardPrefs.showCoordinates
									? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
									: 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
							}`}
						>
							Coordinates: {boardPrefs.showCoordinates ? 'On' : 'Off'}
						</button>
						<button
							type="button"
							aria-pressed={boardPrefs.showLegalMoves}
							onClick={() => updateBoardPrefs({ showLegalMoves: !boardPrefs.showLegalMoves })}
							className={`cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs whitespace-nowrap ${
								boardPrefs.showLegalMoves
									? 'border-[var(--accent)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]'
									: 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
							}`}
						>
							Legal Dots: {boardPrefs.showLegalMoves ? 'On' : 'Off'}
						</button>
					</div>
				</section>
			)}

			{/* Upload Failure Report */}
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

			{/* Empty State: Local PGN File Upload Dropzone */}
			{!deck || !activePuzzle ? (
				<section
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
					className={`flex flex-col items-center justify-center rounded-[var(--radius-md)] border border-dashed px-6 py-16 text-center ${
						isDraggingFile ? 'border-[var(--accent)] bg-[var(--bg-hover)]' : 'border-[var(--border-dashed)] bg-transparent'
					}`}
				>
					<h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Load a FEN-Tagged PGN File</h2>
					<p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
						Upload a local <code className="font-mono text-xs">.pgn</code> file containing tactical puzzles with{' '}
						<code className="font-mono text-xs">[FEN &quot;...&quot;]</code> headers and solution moves.
					</p>
					<div className="mt-6">
						<Button size="md" variant="primary" disabled={isUploading} onClick={() => fileInputRef.current?.click()}>
							{isUploading ? (
								<Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
							) : (
								<Upload className="h-4 w-4" />
							)}
							<span>{isUploading ? 'Parsing PGN...' : 'Choose .pgn File'}</span>
						</Button>
					</div>
				</section>
			) : (
				/* Active Puzzle Workspace */
				<div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(320px,500px)_1fr]">
					{/* Left Column: Board Focal Anchor */}
					<div className="flex flex-col items-start">
						<Chessboard
							fen={displayFen}
							orientation={orientation}
							interactive={boardInteractive}
							boardTheme={boardPrefs.boardTheme}
							pieceSet={boardPrefs.pieceSet}
							showCoordinates={boardPrefs.showCoordinates}
							showLegalMoves={boardPrefs.showLegalMoves}
							lastMove={lastMove}
							hintSquares={hintHighlight}
							wrongSquare={wrongSquare}
							onMoveAttempt={handleMoveAttempt}
						/>
					</div>

					{/* Right Column: Clean Un-Boxed Controls, Moves & Deck Index */}
					<div className="min-w-0 space-y-6">
						{/* Turn & Metadata Header */}
						<div className="space-y-1.5 border-b border-[var(--border-hairline)] pb-4">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex items-center gap-2.5">
									<span
										aria-hidden="true"
										className={`inline-block h-3.5 w-3.5 rounded-[3px] border border-[var(--border-strong)] ${
											activePuzzle.solverColor === 'w' ? 'bg-[#fbf8f1]' : 'bg-[#252b3b]'
										}`}
									/>
									<span className="font-serif text-base font-semibold text-[var(--text-primary)]">{solverSideLabel}</span>
								</div>
								<span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
									Puzzle {puzzleIndex + 1} of {deck.puzzles.length}
								</span>
							</div>

							<div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
								<span className="truncate">{activePuzzle.title}</span>
								{activePuzzle.rating && (
									<>
										<span aria-hidden="true">·</span>
										<span className="font-mono tabular-nums">Rating {activePuzzle.rating}</span>
									</>
								)}
								{activePuzzle.theme && (
									<>
										<span aria-hidden="true">·</span>
										<span className="truncate">{activePuzzle.theme}</span>
									</>
								)}
							</div>
						</div>

						{/* Inline Status Feedback */}
						<div
							role="status"
							aria-live="polite"
							className={`flex items-center gap-2.5 text-sm font-medium ${
								feedback.kind === 'solved'
									? 'text-[var(--status-success)]'
									: feedback.kind === 'wrong'
										? 'text-[var(--status-danger)]'
										: feedback.kind === 'revealed'
											? 'text-[var(--status-warning)]'
											: 'text-[var(--text-primary)]'
							}`}
						>
							{feedback.kind === 'solved' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
							{feedback.kind === 'wrong' && <AlertCircle className="h-4 w-4 shrink-0" />}
							<span>{feedback.message}</span>
						</div>

						{/* Primary Training Controls */}
						<div className="flex flex-wrap items-center gap-2.5">
							<Button size="sm" variant="secondary" disabled={!boardInteractive} onClick={handleHint}>
								<Lightbulb className="h-3.5 w-3.5" />
								<span>{hintTier === 1 ? 'Hint (Target)' : 'Hint'}</span>
							</Button>
							<Button size="sm" variant="secondary" onClick={() => initializePuzzleState(activePuzzle, true)}>
								<RotateCcw className="h-3.5 w-3.5" />
								<span>Retry</span>
							</Button>
							<Button
								size="sm"
								variant="secondary"
								disabled={feedback.kind === 'solved' || feedback.kind === 'revealed'}
								onClick={handleRevealSolution}
							>
								<Eye className="h-3.5 w-3.5" />
								<span>Solution</span>
							</Button>
							<Button size="sm" variant="ghost" onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}>
								<ArrowLeftRight className="h-3.5 w-3.5" />
								<span>Flip Board</span>
							</Button>
						</div>

						{/* Solution Line Progress */}
						<div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
							<div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
								<span className="font-medium uppercase tracking-[0.08em]">Move Line</span>
								<span className="font-mono tabular-nums">
									{Math.min(solutionStep, activePuzzle.solution.length)} / {activePuzzle.solution.length} plies
								</span>
							</div>
							<div className="min-h-[28px] font-mono text-sm leading-relaxed text-[var(--text-primary)] tabular-nums">
								{visibleMoveTokens.length === 0 && !activePuzzle.setupMove ? (
									<span className="text-[var(--text-muted)]">Make your first move on the board.</span>
								) : (
									<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
										{activePuzzle.setupMove && (
											<span className="text-[var(--text-muted)]">
												{activePuzzle.setupMove.color === 'w'
													? `${activePuzzle.setupMove.moveNumber}. `
													: `${activePuzzle.setupMove.moveNumber}... `}
												{activePuzzle.setupMove.san}
											</span>
										)}
										{visibleMoveTokens.map((m, idx) => {
											const showNum = m.color === 'w' || (idx === 0 && !activePuzzle.setupMove);
											const numPrefix = showNum
												? m.color === 'w'
													? `${m.moveNumber}. `
													: `${m.moveNumber}... `
												: '';
											return (
												<span key={`${idx}-${m.lan}`}>
													{numPrefix && <span className="text-[var(--text-muted)]">{numPrefix}</span>}
													<span className="font-medium">{m.san}</span>
												</span>
											);
										})}
										{feedback.kind !== 'solved' &&
											feedback.kind !== 'revealed' &&
											solutionStep < activePuzzle.solution.length && (
												<span className="text-[var(--text-muted)]">···</span>
											)}
									</div>
								)}
							</div>
						</div>

						{/* Puzzle Navigation */}
						<div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
							<div className="flex items-center gap-2">
								<Button
									size="sm"
									variant="ghost"
									disabled={puzzleIndex <= 0}
									onClick={() => selectPuzzleIndex(puzzleIndex - 1)}
								>
									<ChevronLeft className="h-4 w-4" />
									<span>Previous</span>
								</Button>
								<Button
									size="sm"
									variant="ghost"
									disabled={puzzleIndex >= deck.puzzles.length - 1}
									onClick={() => selectPuzzleIndex(puzzleIndex + 1)}
								>
									<span>Next</span>
									<ChevronRight className="h-4 w-4" />
								</Button>
							</div>

							<Button size="sm" variant={feedback.kind === 'solved' ? 'primary' : 'secondary'} onClick={handleNextUnsolved}>
								<span>Next Unsolved</span>
							</Button>
						</div>

						{/* Compact Paginated Puzzle Index Grid */}
						<div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
							<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
								<div className="flex items-center gap-3">
									<span className="font-medium uppercase tracking-[0.08em]">Puzzles in Deck</span>
									{totalIndexPages > 1 && (
										<div className="flex items-center gap-1.5 font-mono tabular-nums">
											<button
												type="button"
												disabled={indexPage <= 0}
												onClick={() => setIndexPage((p) => Math.max(0, p - 1))}
												className="cursor-pointer px-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-40"
												aria-label="Previous puzzle page"
											>
												‹
											</button>
											<span>
												{indexPage * INDEX_PAGE_SIZE + 1}–
												{Math.min((indexPage + 1) * INDEX_PAGE_SIZE, deck.puzzles.length)}
											</span>
											<button
												type="button"
												disabled={indexPage >= totalIndexPages - 1}
												onClick={() => setIndexPage((p) => Math.min(totalIndexPages - 1, p + 1))}
												className="cursor-pointer px-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-40"
												aria-label="Next puzzle page"
											>
												›
											</button>
										</div>
									)}
								</div>
								<button
									type="button"
									onClick={handleResetProgress}
									className="cursor-pointer text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
								>
									Reset Progress
								</button>
							</div>

							<div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto py-0.5">
								{pagedPuzzles.map(({ puzzle: p, idx }) => {
									const status = progress.statuses[p.id] ?? 'unsolved';
									const isCurrent = idx === puzzleIndex;

									let cls =
										'border-[var(--border-hairline)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]';
									if (status === 'solved') {
										cls = 'border-[var(--status-success)] bg-[var(--status-success-bg)] text-[var(--status-success)]';
									} else if (status === 'failed') {
										cls = 'border-[var(--status-danger)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]';
									}

									if (isCurrent) {
										cls += ' ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-canvas)] font-bold';
									}

									const statusLabel = status === 'solved' ? 'Solved' : status === 'failed' ? 'Missed' : 'Unsolved';

									return (
										<button
											key={`${p.id}-${idx}`}
											type="button"
											onClick={() => selectPuzzleIndex(idx)}
											aria-label={`Puzzle ${idx + 1}, ${statusLabel}`}
											aria-current={isCurrent ? 'true' : undefined}
											className={`min-h-[34px] min-w-[38px] cursor-pointer rounded-[var(--radius-sm)] border px-2 font-mono text-xs tabular-nums ${cls}`}
										>
											{idx + 1}
										</button>
									);
								})}
							</div>

							{/* Skipped / Error Details & Persistence Note */}
							{(deck.skippedCount > 0 || deck.persistedSubset) && (
								<div className="space-y-2 pt-1 text-xs text-[var(--text-muted)]">
									<div className="flex flex-wrap items-center gap-3">
										{deck.skippedCount > 0 && (
											<span>
												Skipped {deck.skippedCount.toLocaleString()} {deck.skippedCount === 1 ? 'entry' : 'entries'}{' '}
												with errors
												{deck.errorBreakdown
													? ` (${deck.errorBreakdown.noFen} missing FEN, ${deck.errorBreakdown.invalidFen} invalid FEN, ${deck.errorBreakdown.noMoves} move errors)`
													: ''}
												.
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
											Large deck loaded in memory ({deck.puzzles.length.toLocaleString()} puzzles); the first 500 are
											cached for reload.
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
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
