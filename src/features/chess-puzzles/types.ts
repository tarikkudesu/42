import type { Color, PieceSymbol, Square } from 'chess.js';

export type PuzzleStatus = 'unsolved' | 'solved' | 'failed';

export type BoardThemeId = 'parchment' | 'green' | 'walnut' | 'slate' | 'midnight';

export type PieceSetId = 'classic' | 'neo' | 'minimal';

export interface ChessBoardPreferences {
	boardTheme: BoardThemeId;
	pieceSet: PieceSetId;
	showCoordinates: boolean;
	showLegalMoves: boolean;
}

export interface ChessPuzzleMove {
	san: string;
	lan: string;
	from: Square;
	to: Square;
	promotion?: PieceSymbol;
	color: Color;
	moveNumber: number;
}

export interface ChessPuzzle {
	id: string;
	index: number;
	title: string;
	fen: string;
	setupMove?: ChessPuzzleMove;
	solverColor: Color;
	solution: ChessPuzzleMove[];
	rating?: string;
	theme?: string;
}

export type PgnSkipReason = 'missing-fen' | 'invalid-fen' | 'invalid-moves';

export interface PgnErrorDetail {
	entryNumber: number;
	label: string;
	reason: PgnSkipReason;
	detail: string;
}

export interface PgnParseProgress {
	processedBlocks: number;
	totalBlocks: number;
	validCount: number;
	skippedCount: number;
}

export interface PgnParseSummary {
	puzzles: ChessPuzzle[];
	totalBlocks: number;
	skippedNoFen: number;
	skippedInvalidFen: number;
	skippedNoMoves: number;
	errorSamples: PgnErrorDetail[];
	cancelled?: boolean;
}

export interface ChessDeckStorage {
	fileName: string;
	uploadedAt: number;
	puzzles: ChessPuzzle[];
	totalBlocks: number;
	skippedCount: number;
	errorBreakdown?: {
		noFen: number;
		invalidFen: number;
		noMoves: number;
	};
	errorSamples?: PgnErrorDetail[];
	persistedSubset?: boolean;
}

export interface PuzzleProgressState {
	statuses: Record<string, PuzzleStatus>;
	currentStreak: number;
	bestStreak: number;
	lastPuzzleIndex: number;
}
