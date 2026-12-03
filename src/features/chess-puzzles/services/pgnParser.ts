import { Chess, validateFen, type Color, type Move } from 'chess.js';
import type {
  ChessPuzzle,
  ChessPuzzleMove,
  PgnErrorDetail,
  PgnParseProgress,
  PgnParseSummary,
} from '../types';

const TAG_LINE_RE = /^\s*\[\s*([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\s*\]\s*$/;
const MAX_ERROR_SAMPLES = 40;

function hashPuzzleSignature(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `pz-${(hash >>> 0).toString(16)}`;
}

/**
 * Split a multi-game PGN string into individual game blocks while respecting
 * `{ ... }` comments so brackets inside comments never split a puzzle.
 */
function splitPgnGames(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/^\uFEFF/, '');
  const lines = normalized.split('\n');
  const blocks: string[] = [];

  let currentLines: string[] = [];
  let seenMovetext = false;
  let braceDepth = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    const isHeader = braceDepth === 0 && TAG_LINE_RE.test(line);

    if (isHeader && seenMovetext && currentLines.length > 0) {
      const block = currentLines.join('\n').trim();
      if (block) blocks.push(block);
      currentLines = [];
      seenMovetext = false;
    }

    if (trimmed.length > 0 || currentLines.length > 0) {
      currentLines.push(line);
    }

    for (let i = 0; i < line.length; i++) {
      if (line[i] === '{') braceDepth++;
      else if (line[i] === '}' && braceDepth > 0) braceDepth--;
    }

    if (braceDepth === 0 && trimmed.length > 0 && !isHeader) {
      seenMovetext = true;
    }
  }

  const tail = currentLines.join('\n').trim();
  if (tail) blocks.push(tail);
  return blocks;
}

function extractHeaders(block: string): { headers: Record<string, string>; movetext: string } {
  const headers: Record<string, string> = {};
  const moveLines: string[] = [];
  let inHeaders = true;

  for (const line of block.split('\n')) {
    const match = inHeaders ? line.match(TAG_LINE_RE) : null;
    if (match) {
      const key = match[1].trim();
      const value = match[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim();
      headers[key] = value;
    } else {
      if (line.trim().length > 0) {
        inHeaders = false;
      }
      if (!inHeaders) {
        moveLines.push(line);
      }
    }
  }

  return { headers, movetext: moveLines.join('\n').trim() };
}

function findHeaderCaseInsensitive(headers: Record<string, string>, target: string): string | undefined {
  const lower = target.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

/**
 * Fallback mainline SAN extractor for PGNs that contain comments, NAGs, or variations
 * that strict parsers may reject.
 */
function parseMainlineMovesFallback(
  fen: string,
  movetext: string,
): { moves: Move[]; failedToken?: string } {
  let cleaned = '';
  let braceDepth = 0;
  let parenDepth = 0;

  for (let i = 0; i < movetext.length; i++) {
    const ch = movetext[i];
    if (ch === ';' && braceDepth === 0 && parenDepth === 0) {
      while (i < movetext.length && movetext[i] !== '\n') i++;
      cleaned += ' ';
      continue;
    }
    if (ch === '{' && parenDepth === 0) {
      braceDepth++;
      continue;
    }
    if (ch === '}' && parenDepth === 0 && braceDepth > 0) {
      braceDepth--;
      cleaned += ' ';
      continue;
    }
    if (braceDepth > 0) continue;

    if (ch === '(') {
      parenDepth++;
      continue;
    }
    if (ch === ')' && parenDepth > 0) {
      parenDepth--;
      cleaned += ' ';
      continue;
    }
    if (parenDepth > 0) continue;

    cleaned += ch;
  }

  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => {
      if (!t) return false;
      if (/^\d+\.+$/.test(t)) return false;
      if (/^\$\d+$/.test(t)) return false;
      if (t === '1-0' || t === '0-1' || t === '1/2-1/2' || t === '*') return false;
      return true;
    })
    .map((t) => t.replace(/^\d+\.+/, '').replace(/[!?]+$/, ''))
    .filter(Boolean);

  const chess = new Chess(fen);
  const moves: Move[] = [];
  for (const token of tokens) {
    try {
      const m = chess.move(token);
      if (m) {
        moves.push(m);
      } else {
        return { moves, failedToken: token };
      }
    } catch {
      return { moves, failedToken: token };
    }
  }
  return { moves };
}

function buildPuzzleMoves(fen: string, verboseMoves: Move[]): ChessPuzzleMove[] {
  const startParts = fen.trim().split(/\s+/);
  const startMoveNum = Number.parseInt(startParts[5] ?? '1', 10);
  let currentMoveNum = Number.isFinite(startMoveNum) && startMoveNum > 0 ? startMoveNum : 1;

  return verboseMoves.map((m, idx) => {
    const moveNumber = idx === 0 ? currentMoveNum : m.color === 'w' ? ++currentMoveNum : currentMoveNum;
    return {
      san: m.san,
      lan: m.lan,
      from: m.from,
      to: m.to,
      promotion: m.promotion,
      color: m.color,
      moveNumber,
    };
  });
}

/**
 * Determine whether move 0 in the PGN is an opponent setup/blunder move (Lichess style)
 * rather than the solver's first move.
 */
function hasLeadingSetupMove(
  headers: Record<string, string>,
  fenTurn: Color,
  moves: ChessPuzzleMove[],
): boolean {
  if (moves.length < 2) return false;

  const lastMove = moves[moves.length - 1];
  const result = findHeaderCaseInsensitive(headers, 'Result');
  const site = findHeaderCaseInsensitive(headers, 'Site') ?? '';
  const hasLichessPuzzleTags = Boolean(
    findHeaderCaseInsensitive(headers, 'PuzzleRating') ||
      findHeaderCaseInsensitive(headers, 'Themes') ||
      findHeaderCaseInsensitive(headers, 'RatingDeviation') ||
      findHeaderCaseInsensitive(headers, 'NbPlays') ||
      site.includes('lichess.org'),
  );

  if (result === '1-0' && fenTurn === 'b') return true;
  if (result === '0-1' && fenTurn === 'w') return true;

  if (moves.length % 2 === 0) return true;

  if (lastMove.san.endsWith('#') && lastMove.color !== fenTurn) return true;

  if (hasLichessPuzzleTags && lastMove.color !== fenTurn) return true;

  return false;
}

function buildPuzzleTitle(headers: Record<string, string>, index: number): string {
  const event = findHeaderCaseInsensitive(headers, 'Event');
  const white = findHeaderCaseInsensitive(headers, 'White');
  const black = findHeaderCaseInsensitive(headers, 'Black');
  const cleanEvent = event && event !== '?' ? event : null;

  const hasNamedPlayers =
    white &&
    black &&
    white !== '?' &&
    black !== '?' &&
    !(white.toLowerCase() === 'white' && black.toLowerCase() === 'black');

  if (hasNamedPlayers) {
    return cleanEvent ? `${cleanEvent}: ${white} vs ${black}` : `${white} vs ${black}`;
  }
  if (cleanEvent) return cleanEvent;
  return `Puzzle #${index + 1}`;
}

type BlockParseOutcome =
  | { ok: true; puzzle: ChessPuzzle }
  | { ok: false; error: PgnErrorDetail };

function parseSinglePgnBlock(
  block: string,
  blockIndex: number,
  validPuzzleIndex: number,
): BlockParseOutcome {
  const { headers, movetext } = extractHeaders(block);
  const label = buildPuzzleTitle(headers, blockIndex);
  const fen = findHeaderCaseInsensitive(headers, 'FEN');

  if (!fen) {
    return {
      ok: false,
      error: {
        entryNumber: blockIndex + 1,
        label,
        reason: 'missing-fen',
        detail: 'Missing [FEN "..."] header tag.',
      },
    };
  }

  const fenCheck = validateFen(fen);
  if (!fenCheck.ok) {
    return {
      ok: false,
      error: {
        entryNumber: blockIndex + 1,
        label,
        reason: 'invalid-fen',
        detail: fenCheck.error ? `Invalid FEN: ${fenCheck.error}` : 'Invalid FEN string.',
      },
    };
  }

  let verboseMoves: Move[] = [];
  let failedToken: string | undefined;

  try {
    const game = new Chess();
    game.loadPgn(block);
    const parsedFen = findHeaderCaseInsensitive(game.getHeaders(), 'FEN');
    if (parsedFen) {
      verboseMoves = game.history({ verbose: true });
    }
  } catch {
    verboseMoves = [];
  }

  if (verboseMoves.length === 0) {
    const fallback = parseMainlineMovesFallback(fen, movetext);
    verboseMoves = fallback.moves;
    failedToken = fallback.failedToken;
  }

  if (verboseMoves.length === 0) {
    return {
      ok: false,
      error: {
        entryNumber: blockIndex + 1,
        label,
        reason: 'invalid-moves',
        detail: failedToken
          ? `Illegal or unreadable move "${failedToken}".`
          : 'No valid solution moves found.',
      },
    };
  }

  const startBoard = new Chess(fen);
  const fenTurn = startBoard.turn();
  const allMoves = buildPuzzleMoves(fen, verboseMoves);
  const usesSetupMove = hasLeadingSetupMove(headers, fenTurn, allMoves);

  const setupMove = usesSetupMove ? allMoves[0] : undefined;
  const solution = usesSetupMove ? allMoves.slice(1) : allMoves;

  if (solution.length === 0) {
    return {
      ok: false,
      error: {
        entryNumber: blockIndex + 1,
        label,
        reason: 'invalid-moves',
        detail: 'Puzzle contains only one move and no player reply.',
      },
    };
  }

  const solverColor: Color = setupMove ? (setupMove.color === 'w' ? 'b' : 'w') : fenTurn;
  const id = hashPuzzleSignature(`${fen}|${allMoves.map((m) => m.lan).join(',')}`);
  const rating =
    findHeaderCaseInsensitive(headers, 'PuzzleRating') ??
    findHeaderCaseInsensitive(headers, 'Rating') ??
    undefined;
  const theme =
    findHeaderCaseInsensitive(headers, 'Themes') ??
    findHeaderCaseInsensitive(headers, 'Theme') ??
    findHeaderCaseInsensitive(headers, 'Opening') ??
    undefined;

  return {
    ok: true,
    puzzle: {
      id,
      index: validPuzzleIndex,
      title: buildPuzzleTitle(headers, validPuzzleIndex),
      fen,
      setupMove,
      solverColor,
      solution,
      rating: rating && rating !== '?' ? rating : undefined,
      theme: theme && theme !== '?' ? theme : undefined,
    },
  };
}

export function parseFenPgnPuzzles(rawPgn: string): PgnParseSummary {
  const blocks = splitPgnGames(rawPgn);
  const puzzles: ChessPuzzle[] = [];
  const errorSamples: PgnErrorDetail[] = [];

  let skippedNoFen = 0;
  let skippedInvalidFen = 0;
  let skippedNoMoves = 0;

  for (let i = 0; i < blocks.length; i++) {
    const outcome = parseSinglePgnBlock(blocks[i], i, puzzles.length);
    if (outcome.ok) {
      puzzles.push(outcome.puzzle);
    } else {
      if (outcome.error.reason === 'missing-fen') skippedNoFen++;
      else if (outcome.error.reason === 'invalid-fen') skippedInvalidFen++;
      else skippedNoMoves++;

      if (errorSamples.length < MAX_ERROR_SAMPLES) {
        errorSamples.push(outcome.error);
      }
    }
  }

  return {
    puzzles,
    totalBlocks: blocks.length,
    skippedNoFen,
    skippedInvalidFen,
    skippedNoMoves,
    errorSamples,
  };
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

export async function parseFenPgnPuzzlesAsync(
  rawPgn: string,
  options?: {
    onProgress?: (progress: PgnParseProgress) => void;
    signal?: AbortSignal;
  },
): Promise<PgnParseSummary> {
  const blocks = splitPgnGames(rawPgn);
  const puzzles: ChessPuzzle[] = [];
  const errorSamples: PgnErrorDetail[] = [];

  let skippedNoFen = 0;
  let skippedInvalidFen = 0;
  let skippedNoMoves = 0;

  options?.onProgress?.({
    processedBlocks: 0,
    totalBlocks: blocks.length,
    validCount: 0,
    skippedCount: 0,
  });

  if (blocks.length > 0) {
    await yieldToMainThread();
  }

  let sliceStart = performance.now();

  for (let i = 0; i < blocks.length; i++) {
    if (options?.signal?.aborted) {
      return {
        puzzles,
        totalBlocks: blocks.length,
        skippedNoFen,
        skippedInvalidFen,
        skippedNoMoves,
        errorSamples,
        cancelled: true,
      };
    }

    const outcome = parseSinglePgnBlock(blocks[i], i, puzzles.length);
    if (outcome.ok) {
      puzzles.push(outcome.puzzle);
    } else {
      if (outcome.error.reason === 'missing-fen') skippedNoFen++;
      else if (outcome.error.reason === 'invalid-fen') skippedInvalidFen++;
      else skippedNoMoves++;

      if (errorSamples.length < MAX_ERROR_SAMPLES) {
        errorSamples.push(outcome.error);
      }
    }

    const processed = i + 1;
    const elapsed = performance.now() - sliceStart;
    if (elapsed >= 14 || processed === blocks.length) {
      options?.onProgress?.({
        processedBlocks: processed,
        totalBlocks: blocks.length,
        validCount: puzzles.length,
        skippedCount: skippedNoFen + skippedInvalidFen + skippedNoMoves,
      });
      if (processed < blocks.length) {
        await yieldToMainThread();
        sliceStart = performance.now();
      }
    }
  }

  return {
    puzzles,
    totalBlocks: blocks.length,
    skippedNoFen,
    skippedInvalidFen,
    skippedNoMoves,
    errorSamples,
  };
}
