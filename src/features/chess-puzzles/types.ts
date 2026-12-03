import type { Color, PieceSymbol, Square } from 'chess.js';

export type PuzzleStatus = 'unsolved' | 'solved' | 'failed';

export type BoardThemeId =
  | 'parchment'
  | 'celestia'
  | 'green'
  | 'walnut'
  | 'rosewood'
  | 'slate'
  | 'midnight'
  | 'inazuma'
  | 'sumeru'
  | 'obsidian';

export type PieceSetId = 'classic' | 'neo' | 'minimal' | 'royal' | 'alpha';

export type BoardSizeId = 'compact' | 'standard' | 'large' | 'theater';

export type CoordinatePosition = 'inside' | 'rim' | 'hidden';

export type BoardFrameStyle = 'hairline' | 'framed';

export type SoundPackId = 'wood' | 'celestial' | 'minimal';

export interface ChessBoardPreferences {
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  boardSize: BoardSizeId;
  coordPosition: CoordinatePosition;
  frameStyle: BoardFrameStyle;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  showLastMove: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  soundPack: SoundPackId;
}

export type StockfishDifficultyId =
  | 'novice'
  | 'casual'
  | 'club'
  | 'tactician'
  | 'master'
  | 'grandmaster';

export type StockfishStyleId =
  | 'varied'
  | 'aggressive'
  | 'positional'
  | 'tactical'
  | 'defensive';

export type TimeControlId = 'untimed' | 'rapid10' | 'blitz5' | 'blitz3';

export type SideChoice = 'w' | 'b' | 'random';

export interface StockfishPreferences {
  difficulty: StockfishDifficultyId;
  style: StockfishStyleId;
  sideChoice: SideChoice;
  timeControl: TimeControlId;
  showEvalBar: boolean;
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
  chapter?: string;
  chapterSubtitle?: string;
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
  isBuiltinStory?: boolean;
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
