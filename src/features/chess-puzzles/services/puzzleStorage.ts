import type {
  BoardThemeId,
  ChessBoardPreferences,
  ChessDeckStorage,
  PieceSetId,
  PuzzleProgressState,
} from '../types';

const DECK_STORAGE_KEY = 'workspace42.chessPuzzles.deck.v1';
const PROGRESS_STORAGE_KEY = 'workspace42.chessPuzzles.progress.v1';
const PREFS_STORAGE_KEY = 'workspace42.chessPuzzles.prefs.v1';

const DEFAULT_PROGRESS: PuzzleProgressState = {
  statuses: {},
  currentStreak: 0,
  bestStreak: 0,
  lastPuzzleIndex: 0,
};

export const DEFAULT_BOARD_PREFERENCES: ChessBoardPreferences = {
  boardTheme: 'parchment',
  pieceSet: 'classic',
  showCoordinates: true,
  showLegalMoves: true,
};

export interface BoardThemeDefinition {
  id: BoardThemeId;
  label: string;
  lightSquare: string;
  darkSquare: string;
  selectedSquare: string;
  lastLightSquare: string;
  lastDarkSquare: string;
  coordOnLight: string;
  coordOnDark: string;
  swatchLight: string;
  swatchDark: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardThemeDefinition> = {
  parchment: {
    id: 'parchment',
    label: 'Parchment',
    lightSquare: 'bg-[#ede4d1] dark:bg-[#d8ceb8]',
    darkSquare: 'bg-[#8d7a58] dark:bg-[#495673]',
    selectedSquare: 'bg-[#d3bc8e] dark:bg-[#7d6e4e]',
    lastLightSquare: 'bg-[#e3d2ab] dark:bg-[#c5b999]',
    lastDarkSquare: 'bg-[#a38c5b] dark:bg-[#5c6882]',
    coordOnLight: 'text-[#6c5b3f]/85 dark:text-[#2a3347]/85',
    coordOnDark: 'text-[#ede4d1]/85 dark:text-[#d8ceb8]/80',
    swatchLight: 'bg-[#ede4d1]',
    swatchDark: 'bg-[#8d7a58]',
  },
  green: {
    id: 'green',
    label: 'Tournament',
    lightSquare: 'bg-[#eeeed2]',
    darkSquare: 'bg-[#769656]',
    selectedSquare: 'bg-[#f6f669]',
    lastLightSquare: 'bg-[#f6f682]',
    lastDarkSquare: 'bg-[#baca44]',
    coordOnLight: 'text-[#5b7540]',
    coordOnDark: 'text-[#eeeed2]',
    swatchLight: 'bg-[#eeeed2]',
    swatchDark: 'bg-[#769656]',
  },
  walnut: {
    id: 'walnut',
    label: 'Walnut',
    lightSquare: 'bg-[#f0d9b5]',
    darkSquare: 'bg-[#b58863]',
    selectedSquare: 'bg-[#e6c373]',
    lastLightSquare: 'bg-[#f7ec97]',
    lastDarkSquare: 'bg-[#dac34b]',
    coordOnLight: 'text-[#875f3e]',
    coordOnDark: 'text-[#f0d9b5]',
    swatchLight: 'bg-[#f0d9b5]',
    swatchDark: 'bg-[#b58863]',
  },
  slate: {
    id: 'slate',
    label: 'Slate',
    lightSquare: 'bg-[#dee3e6]',
    darkSquare: 'bg-[#7b8a9b]',
    selectedSquare: 'bg-[#b4c7d9]',
    lastLightSquare: 'bg-[#cddce8]',
    lastDarkSquare: 'bg-[#8da4ba]',
    coordOnLight: 'text-[#4e5b69]',
    coordOnDark: 'text-[#eef2f5]',
    swatchLight: 'bg-[#dee3e6]',
    swatchDark: 'bg-[#7b8a9b]',
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight',
    lightSquare: 'bg-[#cbd5e1]',
    darkSquare: 'bg-[#334155]',
    selectedSquare: 'bg-[#94a3b8]',
    lastLightSquare: 'bg-[#bfdbfe]',
    lastDarkSquare: 'bg-[#475569]',
    coordOnLight: 'text-[#334155]',
    coordOnDark: 'text-[#e2e8f0]',
    swatchLight: 'bg-[#cbd5e1]',
    swatchDark: 'bg-[#334155]',
  },
};

export const PIECE_SET_OPTIONS: { id: PieceSetId; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'neo', label: 'Neo' },
  { id: 'minimal', label: 'Minimal' },
];

export function loadStoredDeck(): ChessDeckStorage | null {
  try {
    const raw = window.localStorage.getItem(DECK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChessDeckStorage;
    if (!parsed || !Array.isArray(parsed.puzzles) || parsed.puzzles.length === 0) {
      return null;
    }
    const migratedPuzzles = parsed.puzzles.map((p) => {
      if (!p.setupMove && Array.isArray(p.solution) && p.solution.length >= 2 && p.solution.length % 2 === 0) {
        const [setupMove, ...solution] = p.solution;
        return {
          ...p,
          setupMove,
          solution,
          solverColor: (setupMove.color === 'w' ? 'b' : 'w') as 'w' | 'b',
        };
      }
      return p;
    });
    return {
      ...parsed,
      puzzles: migratedPuzzles,
    };
  } catch {
    return null;
  }
}

export function saveStoredDeck(deck: ChessDeckStorage): { saved: boolean; partial: boolean } {
  const MAX_PERSISTED_PUZZLES = 500;
  const needsTrim = deck.puzzles.length > MAX_PERSISTED_PUZZLES;
  const payload: ChessDeckStorage = needsTrim
    ? {
        ...deck,
        puzzles: deck.puzzles.slice(0, MAX_PERSISTED_PUZZLES),
        persistedSubset: true,
      }
    : deck;

  try {
    window.localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(payload));
    return { saved: true, partial: needsTrim };
  } catch {
    try {
      const smaller: ChessDeckStorage = {
        ...deck,
        puzzles: deck.puzzles.slice(0, 150),
        persistedSubset: true,
      };
      window.localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(smaller));
      return { saved: true, partial: true };
    } catch {
      return { saved: false, partial: false };
    }
  }
}

export function clearStoredDeck(): void {
  try {
    window.localStorage.removeItem(DECK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadPuzzleProgress(): PuzzleProgressState {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PuzzleProgressState>;
    return {
      statuses: parsed.statuses && typeof parsed.statuses === 'object' ? parsed.statuses : {},
      currentStreak: typeof parsed.currentStreak === 'number' ? parsed.currentStreak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      lastPuzzleIndex: typeof parsed.lastPuzzleIndex === 'number' ? parsed.lastPuzzleIndex : 0,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function savePuzzleProgress(state: PuzzleProgressState): void {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function resetPuzzleProgress(): PuzzleProgressState {
  const fresh: PuzzleProgressState = {
    statuses: {},
    currentStreak: 0,
    bestStreak: 0,
    lastPuzzleIndex: 0,
  };
  savePuzzleProgress(fresh);
  return fresh;
}

export function loadBoardPreferences(): ChessBoardPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BOARD_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<ChessBoardPreferences>;
    return {
      boardTheme:
        parsed.boardTheme && parsed.boardTheme in BOARD_THEMES
          ? parsed.boardTheme
          : DEFAULT_BOARD_PREFERENCES.boardTheme,
      pieceSet:
        parsed.pieceSet === 'classic' || parsed.pieceSet === 'neo' || parsed.pieceSet === 'minimal'
          ? parsed.pieceSet
          : DEFAULT_BOARD_PREFERENCES.pieceSet,
      showCoordinates:
        typeof parsed.showCoordinates === 'boolean'
          ? parsed.showCoordinates
          : DEFAULT_BOARD_PREFERENCES.showCoordinates,
      showLegalMoves:
        typeof parsed.showLegalMoves === 'boolean'
          ? parsed.showLegalMoves
          : DEFAULT_BOARD_PREFERENCES.showLegalMoves,
    };
  } catch {
    return { ...DEFAULT_BOARD_PREFERENCES };
  }
}

export function saveBoardPreferences(prefs: ChessBoardPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}
