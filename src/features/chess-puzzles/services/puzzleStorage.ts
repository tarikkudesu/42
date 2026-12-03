import { validateFen } from 'chess.js';
import type {
  BoardFrameStyle,
  BoardSizeId,
  BoardThemeId,
  ChessBoardPreferences,
  ChessDeckStorage,
  CoordinatePosition,
  PieceSetId,
  PuzzleProgressState,
  SoundPackId,
  StockfishDifficultyId,
  StockfishPreferences,
  StockfishStyleId,
  TimeControlId,
} from '../types';

const DECK_STORAGE_KEY = 'workspace42.chessPuzzles.deck.v1';
const DECK_CLEARED_KEY = 'workspace42.chessPuzzles.cleared.v1';
const PROGRESS_STORAGE_KEY = 'workspace42.chessPuzzles.progress.v1';
const PREFS_STORAGE_KEY = 'workspace42.chessPuzzles.prefs.v2';
const STOCKFISH_PREFS_STORAGE_KEY = 'workspace42.chessStockfish.prefs.v1';

const DEFAULT_PROGRESS: PuzzleProgressState = {
  statuses: {},
  currentStreak: 0,
  bestStreak: 0,
  lastPuzzleIndex: 0,
};

export const DEFAULT_BOARD_PREFERENCES: ChessBoardPreferences = {
  boardTheme: 'parchment',
  pieceSet: 'classic',
  boardSize: 'large',
  coordPosition: 'inside',
  frameStyle: 'framed',
  showCoordinates: true,
  showLegalMoves: true,
  showLastMove: true,
  soundEnabled: true,
  soundVolume: 0.7,
  soundPack: 'wood',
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
  frameClass: string;
  rimTextClass: string;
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
    frameClass: 'bg-[#5c4f38] dark:bg-[#2a3142] border-[#8b6a32]',
    rimTextClass: 'text-[#ede4d1]',
  },
  celestia: {
    id: 'celestia',
    label: 'Celestia',
    lightSquare: 'bg-[#f6f1e4]',
    darkSquare: 'bg-[#9b8257]',
    selectedSquare: 'bg-[#e5c97b]',
    lastLightSquare: 'bg-[#efe2b4]',
    lastDarkSquare: 'bg-[#b79a61]',
    coordOnLight: 'text-[#6d5936]',
    coordOnDark: 'text-[#faf5e9]',
    swatchLight: 'bg-[#f6f1e4]',
    swatchDark: 'bg-[#9b8257]',
    frameClass: 'bg-[#463a26] border-[#d3bc8e]',
    rimTextClass: 'text-[#f6f1e4]',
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
    frameClass: 'bg-[#3c4d2d] border-[#5f7847]',
    rimTextClass: 'text-[#eeeed2]',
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
    frameClass: 'bg-[#4e3624] border-[#8b6240]',
    rimTextClass: 'text-[#f0d9b5]',
  },
  rosewood: {
    id: 'rosewood',
    label: 'Rosewood',
    lightSquare: 'bg-[#f3e5df]',
    darkSquare: 'bg-[#8b4b43]',
    selectedSquare: 'bg-[#e6b89c]',
    lastLightSquare: 'bg-[#f4d4bf]',
    lastDarkSquare: 'bg-[#ab6356]',
    coordOnLight: 'text-[#6e3832]',
    coordOnDark: 'text-[#f7ece7]',
    swatchLight: 'bg-[#f3e5df]',
    swatchDark: 'bg-[#8b4b43]',
    frameClass: 'bg-[#452320] border-[#8c4f46]',
    rimTextClass: 'text-[#f3e5df]',
  },
  sumeru: {
    id: 'sumeru',
    label: 'Sumeru Jade',
    lightSquare: 'bg-[#e8f0e6]',
    darkSquare: 'bg-[#45725c]',
    selectedSquare: 'bg-[#b7d9a7]',
    lastLightSquare: 'bg-[#d5e8c8]',
    lastDarkSquare: 'bg-[#5c8d71]',
    coordOnLight: 'text-[#2e5240]',
    coordOnDark: 'text-[#e8f0e6]',
    swatchLight: 'bg-[#e8f0e6]',
    swatchDark: 'bg-[#45725c]',
    frameClass: 'bg-[#223c2f] border-[#5f8d72]',
    rimTextClass: 'text-[#e8f0e6]',
  },
  inazuma: {
    id: 'inazuma',
    label: 'Inazuma',
    lightSquare: 'bg-[#ece7f5]',
    darkSquare: 'bg-[#5e5184]',
    selectedSquare: 'bg-[#c5b3e6]',
    lastLightSquare: 'bg-[#dcd0f2]',
    lastDarkSquare: 'bg-[#7868a6]',
    coordOnLight: 'text-[#423763]',
    coordOnDark: 'text-[#f2eef9]',
    swatchLight: 'bg-[#ece7f5]',
    swatchDark: 'bg-[#5e5184]',
    frameClass: 'bg-[#2c2543] border-[#826cc2]',
    rimTextClass: 'text-[#ece7f5]',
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
    frameClass: 'bg-[#36404b] border-[#667687]',
    rimTextClass: 'text-[#eef2f5]',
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
    frameClass: 'bg-[#192231] border-[#4b5b73]',
    rimTextClass: 'text-[#e2e8f0]',
  },
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian',
    lightSquare: 'bg-[#5b6270]',
    darkSquare: 'bg-[#262b35]',
    selectedSquare: 'bg-[#8d7648]',
    lastLightSquare: 'bg-[#797056]',
    lastDarkSquare: 'bg-[#423f34]',
    coordOnLight: 'text-[#e8e3d8]',
    coordOnDark: 'text-[#c9c3b8]',
    swatchLight: 'bg-[#5b6270]',
    swatchDark: 'bg-[#262b35]',
    frameClass: 'bg-[#15181f] border-[#8b6a32]',
    rimTextClass: 'text-[#d3bc8e]',
  },
};

export const PIECE_SET_OPTIONS: { id: PieceSetId; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'neo', label: 'Neo' },
  { id: 'royal', label: 'Royal Gilded' },
  { id: 'alpha', label: 'Alpha' },
  { id: 'minimal', label: 'Minimal' },
];

export const BOARD_SIZE_OPTIONS: { id: BoardSizeId; label: string; maxPx: number }[] = [
  { id: 'compact', label: 'Compact', maxPx: 540 },
  { id: 'standard', label: 'Standard', maxPx: 660 },
  { id: 'large', label: 'Large', maxPx: 800 },
  { id: 'theater', label: 'Theater', maxPx: 880 },
];

export const SOUND_PACK_OPTIONS: { id: SoundPackId; label: string }[] = [
  { id: 'wood', label: 'Wood Board' },
  { id: 'celestial', label: 'Celestial' },
  { id: 'minimal', label: 'Minimal' },
];

export function wasDeckExplicitlyCleared(): boolean {
  try {
    return window.localStorage.getItem(DECK_CLEARED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDeckClearedFlag(cleared: boolean): void {
  try {
    if (cleared) {
      window.localStorage.setItem(DECK_CLEARED_KEY, '1');
    } else {
      window.localStorage.removeItem(DECK_CLEARED_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadStoredDeck(): ChessDeckStorage | null {
  try {
    const raw = window.localStorage.getItem(DECK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChessDeckStorage;
    if (!parsed || !Array.isArray(parsed.puzzles) || parsed.puzzles.length === 0) {
      return null;
    }

    const isLegacyBuiltin =
      Boolean(parsed.isBuiltinStory) ||
      parsed.fileName === 'Teyvat Tactical Chronicles' ||
      parsed.fileName === 'Tactical Puzzles';

    let needsPersist = false;
    let nextFileName = parsed.fileName;
    if (isLegacyBuiltin && parsed.fileName !== 'Built-in Puzzles') {
      nextFileName = 'Built-in Puzzles';
      needsPersist = true;
    }

    const migratedPuzzles = parsed.puzzles
      .filter((p) => {
        const valid = Boolean(p && typeof p.fen === 'string' && validateFen(p.fen).ok);
        if (!valid) needsPersist = true;
        return valid;
      })
      .map((p, idx) => {
        let next = p;

        if (
          !next.setupMove &&
          Array.isArray(next.solution) &&
          next.solution.length >= 2 &&
          next.solution.length % 2 === 0
        ) {
          const [setupMove, ...solution] = next.solution;
          next = {
            ...next,
            setupMove,
            solution,
            solverColor: (setupMove.color === 'w' ? 'b' : 'w') as 'w' | 'b',
          };
          needsPersist = true;
        }

        if (isLegacyBuiltin) {
          if (
            next.id === 'story-act1-01' &&
            next.fen === '6k1/4pppp/8/8/8/B7/5PPP/3R2K1 b - - 0 28'
          ) {
            next = {
              ...next,
              fen: '6k1/p3pppp/8/8/8/B7/5PPP/3R2K1 b - - 0 28',
              setupMove: {
                san: 'a6',
                lan: 'a7a6',
                from: 'a7',
                to: 'a6',
                color: 'b',
                moveNumber: 28,
              },
              solution: [
                {
                  san: 'Rd8#',
                  lan: 'd1d8',
                  from: 'd1',
                  to: 'd8',
                  color: 'w',
                  moveNumber: 29,
                },
              ],
            };
            needsPersist = true;
          }

          const expectedTitle = `Puzzle #${idx + 1}`;
          if (next.chapter || next.chapterSubtitle || next.title !== expectedTitle) {
            const { chapter: _c, chapterSubtitle: _cs, ...rest } = next;
            next = {
              ...rest,
              title: expectedTitle,
            };
            needsPersist = true;
          }
        }

        return next;
      });

    if (migratedPuzzles.length === 0) {
      return null;
    }

    const result: ChessDeckStorage = {
      ...parsed,
      fileName: nextFileName,
      puzzles: migratedPuzzles,
    };

    if (needsPersist) {
      try {
        window.localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(result));
      } catch {
        // ignore storage write errors
      }
    }

    return result;
  } catch {
    return null;
  }
}

export function saveStoredDeck(deck: ChessDeckStorage): { saved: boolean; partial: boolean } {
  setDeckClearedFlag(false);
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
  setDeckClearedFlag(true);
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
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY) || window.localStorage.getItem('workspace42.chessPuzzles.prefs.v1');
    if (!raw) return { ...DEFAULT_BOARD_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<ChessBoardPreferences>;
    const validPieceSets: PieceSetId[] = ['classic', 'neo', 'minimal', 'royal', 'alpha'];
    const validSizes: BoardSizeId[] = ['compact', 'standard', 'large', 'theater'];
    const validCoords: CoordinatePosition[] = ['inside', 'rim', 'hidden'];
    const validFrames: BoardFrameStyle[] = ['hairline', 'framed'];
    const validPacks: SoundPackId[] = ['wood', 'celestial', 'minimal'];

    const showCoordinates =
      typeof parsed.showCoordinates === 'boolean'
        ? parsed.showCoordinates
        : DEFAULT_BOARD_PREFERENCES.showCoordinates;
    const coordPosition =
      parsed.coordPosition && validCoords.includes(parsed.coordPosition)
        ? parsed.coordPosition
        : showCoordinates
          ? DEFAULT_BOARD_PREFERENCES.coordPosition
          : 'hidden';

    return {
      boardTheme:
        parsed.boardTheme && parsed.boardTheme in BOARD_THEMES
          ? parsed.boardTheme
          : DEFAULT_BOARD_PREFERENCES.boardTheme,
      pieceSet:
        parsed.pieceSet && validPieceSets.includes(parsed.pieceSet)
          ? parsed.pieceSet
          : DEFAULT_BOARD_PREFERENCES.pieceSet,
      boardSize:
        parsed.boardSize && validSizes.includes(parsed.boardSize)
          ? parsed.boardSize
          : DEFAULT_BOARD_PREFERENCES.boardSize,
      coordPosition,
      frameStyle:
        parsed.frameStyle && validFrames.includes(parsed.frameStyle)
          ? parsed.frameStyle
          : DEFAULT_BOARD_PREFERENCES.frameStyle,
      showCoordinates: coordPosition !== 'hidden',
      showLegalMoves:
        typeof parsed.showLegalMoves === 'boolean'
          ? parsed.showLegalMoves
          : DEFAULT_BOARD_PREFERENCES.showLegalMoves,
      showLastMove:
        typeof parsed.showLastMove === 'boolean'
          ? parsed.showLastMove
          : DEFAULT_BOARD_PREFERENCES.showLastMove,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_BOARD_PREFERENCES.soundEnabled,
      soundVolume:
        typeof parsed.soundVolume === 'number' && parsed.soundVolume >= 0 && parsed.soundVolume <= 1
          ? parsed.soundVolume
          : DEFAULT_BOARD_PREFERENCES.soundVolume,
      soundPack:
        parsed.soundPack && validPacks.includes(parsed.soundPack)
          ? parsed.soundPack
          : DEFAULT_BOARD_PREFERENCES.soundPack,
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

export const DEFAULT_STOCKFISH_PREFERENCES: StockfishPreferences = {
  difficulty: 'club',
  style: 'varied',
  sideChoice: 'w',
  timeControl: 'untimed',
  showEvalBar: true,
};

export function loadStockfishPreferences(): StockfishPreferences {
  try {
    const raw = window.localStorage.getItem(STOCKFISH_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STOCKFISH_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<StockfishPreferences>;
    const validDiffs: StockfishDifficultyId[] = [
      'novice',
      'casual',
      'club',
      'tactician',
      'master',
      'grandmaster',
    ];
    const validStyles: StockfishStyleId[] = [
      'varied',
      'aggressive',
      'positional',
      'tactical',
      'defensive',
    ];
    const validTcs: TimeControlId[] = ['untimed', 'rapid10', 'blitz5', 'blitz3'];

    return {
      difficulty:
        parsed.difficulty && validDiffs.includes(parsed.difficulty)
          ? parsed.difficulty
          : DEFAULT_STOCKFISH_PREFERENCES.difficulty,
      style:
        parsed.style && validStyles.includes(parsed.style)
          ? parsed.style
          : DEFAULT_STOCKFISH_PREFERENCES.style,
      sideChoice:
        parsed.sideChoice === 'w' || parsed.sideChoice === 'b' || parsed.sideChoice === 'random'
          ? parsed.sideChoice
          : DEFAULT_STOCKFISH_PREFERENCES.sideChoice,
      timeControl:
        parsed.timeControl && validTcs.includes(parsed.timeControl)
          ? parsed.timeControl
          : DEFAULT_STOCKFISH_PREFERENCES.timeControl,
      showEvalBar:
        typeof parsed.showEvalBar === 'boolean'
          ? parsed.showEvalBar
          : DEFAULT_STOCKFISH_PREFERENCES.showEvalBar,
    };
  } catch {
    return { ...DEFAULT_STOCKFISH_PREFERENCES };
  }
}

export function saveStockfishPreferences(prefs: StockfishPreferences): void {
  try {
    window.localStorage.setItem(STOCKFISH_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}
